from datetime import datetime, timezone
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.ai.gemini_client import generate_json, preference_instruction
from app.core.security import get_current_user
from app.db.mongo import get_database
from app.utils.activity import build_paper_context, format_utc_ts, log_activity

router = APIRouter(prefix="/api/compare", tags=["Compare Papers"])

DIMENSIONS = [
    ("research_objectives", "Research Objectives"),
    ("problem_statement", "Problem Statement"),
    ("methodology", "Methodology"),
    ("algorithms", "Algorithms"),
    ("datasets", "Datasets"),
    ("evaluation_metrics", "Evaluation Metrics"),
    ("results", "Results"),
    ("limitations", "Limitations"),
    ("future_scope", "Future Scope"),
]


class ComparePapersRequest(BaseModel):
    paper_ids: list[str] = Field(..., min_length=2, max_length=5)


def _load_owned_papers_context(
    db: Any, user_id: str, paper_ids: list[str], per_paper_chars: int = 8500
) -> tuple[list[dict[str, Any]], str]:
    valid_ids = [pid for pid in dict.fromkeys(paper_ids) if ObjectId.is_valid(pid)]
    if len(valid_ids) < 2:
        raise HTTPException(
            status_code=400, detail="Select at least two valid uploaded papers."
        )

    docs = list(
        db["papers"].find(
            {
                "_id": {"$in": [ObjectId(pid) for pid in valid_ids]},
                "user_id": user_id,
            }
        )
    )
    if len(docs) < 2:
        raise HTTPException(
            status_code=404, detail="At least two selected papers must belong to your library."
        )

    selected: list[dict[str, Any]] = []
    blocks: list[str] = []
    for doc in docs:
        pid = str(doc["_id"])
        title = doc.get("title") or doc.get("file_name") or "Untitled Paper"
        context, pages = build_paper_context(db, user_id, pid, title, max_chars=per_paper_chars)
        if not context.strip():
            # Fallback to abstract metadata if discovered paper without PDF
            abstract = (doc.get("abstract") or "").strip()
            if abstract:
                context = f"[Paper: {title} | Abstract Metadata]\n{abstract}\n"
            else:
                raise HTTPException(
                    status_code=400,
                    detail=f"Paper '{title}' has no extracted text yet. Wait for PDF processing to complete.",
                )
        selected.append({"id": pid, "title": title, "pages": pages})
        blocks.append(f"=== PAPER: {title} (ID: {pid}) ===\n{context}")

    return selected, "\n\n".join(blocks)


def _serialize_comparison(doc: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "papers": doc.get("papers") or [],
        "table": doc.get("table") or [],
        "summary_explanation": doc.get("summary_explanation") or "",
        "key_differences": doc.get("key_differences") or [],
        "created_at": format_utc_ts(doc.get("created_at")),
    }


@router.get("")
def list_comparisons(
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[dict[str, Any]]:
    db = get_database()
    user_id = str(current_user["_id"])
    docs = list(
        db["comparisons"].find({"user_id": user_id}).sort("created_at", -1).limit(40)
    )
    return [_serialize_comparison(doc) for doc in docs]


@router.get("/{comparison_id}")
def get_comparison(
    comparison_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    if not ObjectId.is_valid(comparison_id):
        raise HTTPException(status_code=404, detail="Comparison not found.")
    db = get_database()
    doc = db["comparisons"].find_one(
        {"_id": ObjectId(comparison_id), "user_id": str(current_user["_id"])}
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Comparison not found.")
    return _serialize_comparison(doc)


@router.post("/run", status_code=status.HTTP_201_CREATED)
def run_comparison(
    payload: ComparePapersRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    db = get_database()
    user_id = str(current_user["_id"])
    selected, combined_context = _load_owned_papers_context(db, user_id, payload.paper_ids)

    dim_list = ", ".join(f'"{k}" ({label})' for k, label in DIMENSIONS)
    paper_titles = ", ".join(p["title"] for p in selected)

    system_instruction = (
        "You are ResearchHub AI comparing academic papers strictly from the provided excerpts. "
        "Distinguish verified evidence from interpretation. Never invent metrics, results, or page numbers. "
        f"{preference_instruction(current_user.get('ai_preferences'))}"
    )
    prompt = f"""Compare these research papers: {paper_titles}
Across these EXACT 9 dimensions: {dim_list}

Return a JSON object with:
{{
  "table": [
    {{
      "dimension_key": "research_objectives",
      "dimension": "Research Objectives",
      "entries": [
        {{"paper_title": "...", "value": "...", "pages": [1]}}
      ]
    }}
  ],
  "summary_explanation": "Clear overall synthesis comparing strengths, trade-offs, and evidence.",
  "key_differences": ["Concise difference 1", "Concise difference 2"]
}}

Paper excerpts:
{combined_context}
"""

    raw = generate_json(prompt=prompt, system_instruction=system_instruction, temperature=0.15)
    now = datetime.now(timezone.utc)
    doc = {
        "user_id": user_id,
        "paper_ids": [p["id"] for p in selected],
        "papers": [{"id": p["id"], "title": p["title"]} for p in selected],
        "table": raw.get("table") if isinstance(raw.get("table"), list) else [],
        "summary_explanation": str(raw.get("summary_explanation") or ""),
        "key_differences": raw.get("key_differences") if isinstance(raw.get("key_differences"), list) else [],
        "created_at": now,
    }
    inserted = db["comparisons"].insert_one(doc)
    doc["_id"] = inserted.inserted_id

    log_activity(
        db=db,
        user_id=user_id,
        action="paper_comparison",
        title=f"Compared {len(selected)} papers",
        metadata={"comparison_id": str(inserted.inserted_id), "paper_ids": doc["paper_ids"]},
    )
    return _serialize_comparison(doc)


@router.delete("/{comparison_id}")
def delete_comparison(
    comparison_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    if not ObjectId.is_valid(comparison_id):
        raise HTTPException(status_code=404, detail="Comparison not found.")
    db = get_database()
    res = db["comparisons"].delete_one(
        {"_id": ObjectId(comparison_id), "user_id": str(current_user["_id"])}
    )
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Comparison not found.")
    return {"message": "Comparison deleted."}
