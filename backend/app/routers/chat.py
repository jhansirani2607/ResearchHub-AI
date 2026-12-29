from datetime import datetime, timezone
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.ai.embeddings import generate_embeddings
from app.ai.gemini_client import generate_text, preference_instruction
from app.ai.vector_store import search_user_embeddings
from app.core.security import get_current_user
from app.db.mongo import get_database
from app.utils.activity import format_utc_ts, log_activity

router = APIRouter(prefix="/api/chat", tags=["Ask AI (RAG)"])


class AskQuestionRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=2000)
    paper_ids: list[str] = Field(..., min_length=1)
    conversation_id: str | None = None
    top_k: int = Field(default=6, ge=1, le=12)


def _serialize_conversation(doc: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "title": doc.get("title") or "Research Chat",
        "paper_ids": doc.get("paper_ids") or [],
        "message_count": int(doc.get("message_count") or 0),
        "updated_at": format_utc_ts(doc.get("updated_at")),
        "created_at": format_utc_ts(doc.get("created_at")),
    }


def _serialize_message(doc: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "role": doc.get("role"),
        "content": doc.get("content") or "",
        "sources": doc.get("sources") or [],
        "not_found": bool(doc.get("not_found", False)),
        "created_at": format_utc_ts(doc.get("created_at")),
    }


@router.get("/conversations")
def list_conversations(
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[dict[str, Any]]:
    db = get_database()
    user_id = str(current_user["_id"])
    docs = list(
        db["conversations"]
        .find({"user_id": user_id})
        .sort("updated_at", -1)
        .limit(40)
    )
    return [_serialize_conversation(doc) for doc in docs]


@router.get("/conversations/{conversation_id}/messages")
def get_conversation_messages(
    conversation_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[dict[str, Any]]:
    if not ObjectId.is_valid(conversation_id):
        raise HTTPException(status_code=404, detail="Conversation not found.")
    db = get_database()
    user_id = str(current_user["_id"])
    conv = db["conversations"].find_one(
        {"_id": ObjectId(conversation_id), "user_id": user_id}
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")

    msgs = list(
        db["messages"]
        .find({"user_id": user_id, "conversation_id": conversation_id})
        .sort("created_at", 1)
    )
    return [_serialize_message(m) for m in msgs]


@router.delete("/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    if not ObjectId.is_valid(conversation_id):
        raise HTTPException(status_code=404, detail="Conversation not found.")
    db = get_database()
    user_id = str(current_user["_id"])
    res = db["conversations"].delete_one(
        {"_id": ObjectId(conversation_id), "user_id": user_id}
    )
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    db["messages"].delete_many(
        {"user_id": user_id, "conversation_id": conversation_id}
    )
    return {"message": "Conversation cleared."}


@router.post("/ask")
def ask_ai_rag(
    payload: AskQuestionRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    db = get_database()
    user_id = str(current_user["_id"])
    question = payload.question.strip()

    # Verify every selected paper belongs strictly to this authenticated user
    valid_ids = [pid for pid in payload.paper_ids if ObjectId.is_valid(pid)]
    if not valid_ids:
        raise HTTPException(status_code=400, detail="Select at least one valid paper.")

    paper_docs = list(
        db["papers"].find(
            {
                "_id": {"$in": [ObjectId(pid) for pid in valid_ids]},
                "user_id": user_id,
            },
            {"title": 1, "file_name": 1, "faiss_indexed": 1},
        )
    )
    if not paper_docs:
        raise HTTPException(
            status_code=404,
            detail="None of the selected papers were found in your library.",
        )

    paper_title_map = {
        str(doc["_id"]): doc.get("title") or doc.get("file_name") or "Untitled Paper"
        for doc in paper_docs
    }
    owned_ids = list(paper_title_map.keys())

    # Resolve or create conversation
    now = datetime.now(timezone.utc)
    conversation_id = payload.conversation_id
    if conversation_id:
        if not ObjectId.is_valid(conversation_id):
            raise HTTPException(status_code=404, detail="Conversation not found.")
        conv = db["conversations"].find_one(
            {"_id": ObjectId(conversation_id), "user_id": user_id}
        )
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found.")
    else:
        title = question[:70] + ("…" if len(question) > 70 else "")
        created_conv = db["conversations"].insert_one(
            {
                "user_id": user_id,
                "title": title,
                "paper_ids": owned_ids,
                "message_count": 0,
                "created_at": now,
                "updated_at": now,
            }
        )
        conversation_id = str(created_conv.inserted_id)

    # Save user question
    db["messages"].insert_one(
        {
            "user_id": user_id,
            "conversation_id": conversation_id,
            "role": "user",
            "content": question,
            "sources": [],
            "not_found": False,
            "created_at": now,
        }
    )

    # Retrieve relevant chunks strictly from user's FAISS index scoped to owned_ids
    try:
        query_vec = generate_embeddings([question])[0]
        hits = search_user_embeddings(
            user_id=user_id,
            query_embedding=query_vec,
            paper_ids=owned_ids,
            top_k=payload.top_k,
        )
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    sources: list[dict[str, Any]] = []
    context_blocks: list[str] = []

    if hits:
        chunk_ids = [hit["chunk_id"] for hit in hits]
        chunk_docs = {
            doc["chunk_id"]: doc
            for doc in db["paper_chunks"].find(
                {"user_id": user_id, "chunk_id": {"$in": chunk_ids}}
            )
        }
        for hit in hits:
            doc = chunk_docs.get(hit["chunk_id"])
            if not doc:
                continue
            pid = doc["paper_id"]
            p_title = paper_title_map.get(pid, "Uploaded Paper")
            page_num = int(doc.get("page_number", 0))
            text = (doc.get("text") or "").strip()
            sources.append(
                {
                    "paper_id": pid,
                    "paper_title": p_title,
                    "page_number": page_num,
                    "chunk_id": hit["chunk_id"],
                    "score": hit.get("score", 0.0),
                    "excerpt": text[:280] + ("…" if len(text) > 280 else ""),
                }
            )
            context_blocks.append(
                f"[Source: {p_title} | Page {page_num}]\n{text}"
            )

    not_found = False
    if not context_blocks:
        not_found = True
        answer = (
            "I could not find relevant indexed content for this question in the "
            "selected papers. Make sure the selected PDFs finished processing "
            "and contain extractable text."
        )
    else:
        # Include recent follow-up turns for context continuity
        prior_msgs = list(
            db["messages"]
            .find({"user_id": user_id, "conversation_id": conversation_id})
            .sort("created_at", -1)
            .limit(7)
        )
        prior_msgs.reverse()
        history_text = "\n".join(
            f"{m['role'].upper()}: {m['content']}" for m in prior_msgs[:-1]
        )

        system_instruction = (
            "You are ResearchHub AI, a strict Retrieval-Augmented Generation (RAG) assistant. "
            "Answer ONLY using the provided retrieved paper excerpts. "
            "Do NOT use outside knowledge to fill gaps. "
            "If the answer is not supported by the excerpts, state explicitly: "
            '"The requested information was not found in the selected papers." '
            "Cite exact source paper names and page numbers for every factual claim. "
            f"{preference_instruction(current_user.get('ai_preferences'))}"
        )
        prompt = f"""Conversation history:
{history_text or "(None — first question)"}

Retrieved paper excerpts:
{chr(10).join(context_blocks)}

User question:
{question}

Answer strictly from the retrieved excerpts with inline [Paper Title, p. X] citations:"""

        answer = generate_text(
            prompt=prompt, system_instruction=system_instruction, temperature=0.15
        )
        if "not found in the selected papers" in answer.lower():
            not_found = True

    reply_time = datetime.now(timezone.utc)
    reply_doc = {
        "user_id": user_id,
        "conversation_id": conversation_id,
        "role": "assistant",
        "content": answer,
        "sources": sources,
        "not_found": not_found,
        "created_at": reply_time,
    }
    inserted_reply = db["messages"].insert_one(reply_doc)
    reply_doc["_id"] = inserted_reply.inserted_id

    db["conversations"].update_one(
        {"_id": ObjectId(conversation_id), "user_id": user_id},
        {
            "$set": {"updated_at": reply_time, "paper_ids": owned_ids},
            "$inc": {"message_count": 2},
        },
    )

    log_activity(
        db=db,
        user_id=user_id,
        action="ai_question",
        title=f"Asked AI: {question[:60]}",
        metadata={"conversation_id": conversation_id, "paper_ids": owned_ids},
    )

    return {
        "conversation_id": conversation_id,
        "message": _serialize_message(reply_doc),
    }
