from datetime import datetime, timezone
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.ai.gemini_client import generate_json, preference_instruction
from app.core.security import get_current_user
from app.db.mongo import get_database
from app.utils.activity import format_utc_ts, log_activity

router = APIRouter(prefix="/api/research-ideas", tags=["Research Idea Discovery"])


class GenerateIdeasRequest(BaseModel):
    topic: str = Field(..., min_length=3, max_length=250)
    context_notes: str = Field(default="", max_length=1500)


def _serialize_ideas(doc: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "topic": doc.get("topic") or "",
        "research_directions": doc.get("research_directions") or [],
        "ideas": doc.get("ideas") or [],
        "verification_notice": doc.get("verification_notice")
        or "All generated ideas are AI suggestions requiring formal literature verification.",
        "created_at": format_utc_ts(doc.get("created_at")),
    }


@router.get("")
def list_research_ideas(
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[dict[str, Any]]:
    db = get_database()
    docs = list(
        db["research_ideas"]
        .find({"user_id": str(current_user["_id"])})
        .sort("created_at", -1)
        .limit(40)
    )
    return [_serialize_ideas(doc) for doc in docs]


@router.post("/generate", status_code=status.HTTP_201_CREATED)
def generate_research_ideas(
    payload: GenerateIdeasRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    db = get_database()
    user_id = str(current_user["_id"])
    topic = payload.topic.strip()

    # Pull titles of the user's actual library papers for context grounding
    user_papers = list(
        db["papers"].find({"user_id": user_id}, {"title": 1, "year": 1}).limit(15)
    )
    library_context = (
        "\n".join(f"- {p.get('title')} ({p.get('year') or 'n.d.'})" for p in user_papers)
        or "No papers currently in user's library."
    )

    system_instruction = (
        "You are ResearchHub AI suggesting exploratory academic research ideas. "
        "Clearly label ideas as suggestions requiring literature review and novelty verification. "
        "Never fabricate DOIs, citation counts, or claim guaranteed uniqueness. "
        f"{preference_instruction(current_user.get('ai_preferences'))}"
    )
    prompt = f"""Research topic: {topic}
Optional context notes: {payload.context_notes or "(none)"}

User's current library papers (reference only if relevant):
{library_context}

Return JSON:
{{
  "research_directions": ["Direction 1", "Direction 2", "Direction 3"],
  "ideas": [
    {{
      "title": "...",
      "motivation": "...",
      "problem_statement": "...",
      "proposed_contributions": ["Contribution 1", "Contribution 2"],
      "related_paper_keywords": ["keyword or topic to search on arXiv/Scholar"],
      "challenges": ["Challenge 1"],
      "future_directions": ["Next step 1"]
    }}
  ],
  "verification_notice": "AI-generated suggestions — verify novelty against arXiv, Semantic Scholar, and recent peer-reviewed venues before starting."
}}
Provide 3–4 concrete, student-feasible final-year B.Tech CSE research ideas."""

    raw = generate_json(prompt=prompt, system_instruction=system_instruction, temperature=0.4)
    now = datetime.now(timezone.utc)
    record = {
        "user_id": user_id,
        "topic": topic,
        "context_notes": payload.context_notes,
        "research_directions": raw.get("research_directions") if isinstance(raw.get("research_directions"), list) else [],
        "ideas": raw.get("ideas") if isinstance(raw.get("ideas"), list) else [],
        "verification_notice": str(
            raw.get("verification_notice")
            or "AI-generated suggestions requiring literature verification."
        ),
        "created_at": now,
    }
    inserted = db["research_ideas"].insert_one(record)
    record["_id"] = inserted.inserted_id

    log_activity(
        db=db,
        user_id=user_id,
        action="research_idea",
        title=f"Generated ideas for: {topic[:55]}",
        metadata={"idea_set_id": str(inserted.inserted_id)},
    )
    return _serialize_ideas(record)


@router.delete("/{idea_set_id}")
def delete_research_ideas(
    idea_set_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    if not ObjectId.is_valid(idea_set_id):
        raise HTTPException(status_code=404, detail="Record not found.")
    db = get_database()
    res = db["research_ideas"].delete_one(
        {"_id": ObjectId(idea_set_id), "user_id": str(current_user["_id"])}
    )
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Record not found.")
    return {"message": "Research ideas deleted."}
