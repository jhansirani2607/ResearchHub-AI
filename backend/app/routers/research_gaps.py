from datetime import datetime, timezone
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.ai.gemini_client import generate_json, preference_instruction
from app.core.security import get_current_user
from app.db.mongo import get_database
from app.routers.compare import _load_owned_papers_context
from app.utils.activity import build_paper_context, format_utc_ts, log_activity

router = APIRouter(prefix="/api/research-gaps", tags=["Research Gap Validation"])


class ResearchGapRequest(BaseModel):
    paper_ids: list[str] = Field(..., min_length=1, max_length=6)


def _serialize_gap(doc: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "papers": doc.get("papers") or [],
        "gaps": doc.get("gaps") or [],
        "coverage_limitation": doc.get("coverage_limitation") or "",
        "research_opportunities": doc.get("research_opportunities") or [],
        "created_at": format_utc_ts(doc.get("created_at")),
    }


@router.get("")
def list_research_gaps(
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[dict[str, Any]]:
    db = get_database()
    docs = list(
        db["research_gaps"]
        .find({"user_id": str(current_user["_id"])})
        .sort("created_at", -1)
        .limit(40)
    )
    return [_serialize_gap(doc) for doc in docs]


@router.post("/run", status_code=status.HTTP_201_CREATED)
def validate_research_gaps(
    payload: ResearchGapRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    db = get_database()
    user_id = str(current_user["_id"])

    if len(payload.paper_ids) >= 2:
        selected, combined_context = _load_owned_papers_context(db, user_id, payload.paper_ids, per_paper_chars=8000)
    else:
        pid = payload.paper_ids[0]
        if not ObjectId.is_valid(pid):
            raise HTTPException(status_code=400, detail="Invalid paper ID.")
        doc = db["papers"].find_one({"_id": ObjectId(pid), "user_id": user_id})
        if not doc:
            raise HTTPException(status_code=404, detail="Paper not found.")
        title = doc.get("title") or doc.get("file_name") or "Untitled Paper"
        context, pages = build_paper_context(db, user_id, pid, title, max_chars=16000)
        if not context.strip():
            raise HTTPException(status_code=400, detail="Selected paper has no extracted text yet.")
        selected = [{"id": pid, "title": title, "pages": pages}]
        combined_context = f"=== PAPER: {title} ===\n{context}"

    system_instruction = (
        "You are ResearchHub AI validating potential research gaps honestly. "
        "NEVER claim a research gap is globally unique, novel, or proven without full literature coverage. "
        "Classify each finding strictly as 'evidence_supported_gap' (explicitly cited limitation across paper(s)) "
        "or 'potential_gap' (inferred opportunity requiring further literature search). "
        f"{preference_instruction(current_user.get('ai_preferences'))}"
    )
    prompt = f"""Analyze limitations and unexplored areas across ONLY these {len(selected)} selected paper(s).

Return JSON:
{{
  "gaps": [
    {{
      "title": "...",
      "classification": "evidence_supported_gap" | "potential_gap",
      "description": "...",
      "supporting_references": [
        {{"paper_title": "...", "pages": [1], "evidence": "..."}}
      ],
      "confidence": "low" | "moderate",
      "reason_and_limitations": "..."
    }}
  ],
  "coverage_limitation": "Explicit warning that only {len(selected)} paper(s) were inspected and broader literature review is required.",
  "research_opportunities": ["Opportunity 1", "Opportunity 2"]
}}

Paper excerpts:
{combined_context}
"""
    raw = generate_json(prompt=prompt, system_instruction=system_instruction, temperature=0.2)
    now = datetime.now(timezone.utc)
    record = {
        "user_id": user_id,
        "paper_ids": [p["id"] for p in selected],
        "papers": [{"id": p["id"], "title": p["title"]} for p in selected],
        "gaps": raw.get("gaps") if isinstance(raw.get("gaps"), list) else [],
        "coverage_limitation": str(
            raw.get("coverage_limitation")
            or f"Based solely on {len(selected)} selected paper(s); broader literature verification is required."
        ),
        "research_opportunities": raw.get("research_opportunities") if isinstance(raw.get("research_opportunities"), list) else [],
        "created_at": now,
    }
    inserted = db["research_gaps"].insert_one(record)
    record["_id"] = inserted.inserted_id

    log_activity(
        db=db,
        user_id=user_id,
        action="research_gap",
        title=f"Validated gaps across {len(selected)} paper(s)",
        metadata={"gap_id": str(inserted.inserted_id), "paper_ids": record["paper_ids"]},
    )
    return _serialize_gap(record)


@router.delete("/{gap_id}")
def delete_gap_analysis(
    gap_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    if not ObjectId.is_valid(gap_id):
        raise HTTPException(status_code=404, detail="Record not found.")
    db = get_database()
    res = db["research_gaps"].delete_one(
        {"_id": ObjectId(gap_id), "user_id": str(current_user["_id"])}
    )
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Record not found.")
    return {"message": "Research gap analysis deleted."}
