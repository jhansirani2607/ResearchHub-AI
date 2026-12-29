from datetime import datetime, timezone
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.ai.gemini_client import generate_json, preference_instruction
from app.core.security import get_current_user
from app.db.mongo import get_database
from app.routers.compare import _load_owned_papers_context
from app.utils.activity import format_utc_ts, log_activity

router = APIRouter(prefix="/api/contradictions", tags=["Contradiction Analysis"])


class ContradictionRequest(BaseModel):
    paper_ids: list[str] = Field(..., min_length=2, max_length=5)


def _serialize_contradiction(doc: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "papers": doc.get("papers") or [],
        "findings": doc.get("findings") or [],
        "methodological_differences": doc.get("methodological_differences") or [],
        "overall_note": doc.get("overall_note") or "",
        "created_at": format_utc_ts(doc.get("created_at")),
    }


@router.get("")
def list_contradictions(
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[dict[str, Any]]:
    db = get_database()
    docs = list(
        db["contradictions"]
        .find({"user_id": str(current_user["_id"])})
        .sort("created_at", -1)
        .limit(40)
    )
    return [_serialize_contradiction(doc) for doc in docs]


@router.post("/run", status_code=status.HTTP_201_CREATED)
def run_contradiction_analysis(
    payload: ContradictionRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    db = get_database()
    user_id = str(current_user["_id"])
    selected, combined_context = _load_owned_papers_context(db, user_id, payload.paper_ids)

    system_instruction = (
        "You are ResearchHub AI analyzing potential contradictions across academic papers. "
        "Carefully distinguish TRUE contradictions from differences caused by different datasets, metrics, "
        "experimental setups, or assumptions. Never fabricate quotes or page numbers. "
        "If no contradictions are found, return an empty findings list and explain why. "
        f"{preference_instruction(current_user.get('ai_preferences'))}"
    )
    prompt = f"""Inspect these papers for conflicting findings, assumptions, metrics, datasets, or experimental conditions.

Return JSON:
{{
  "findings": [
    {{
      "topic": "...",
      "type": "direct_contradiction" | "condition_difference",
      "paper_a": {{"title": "...", "pages": [1], "evidence": "..."}},
      "paper_b": {{"title": "...", "pages": [2], "evidence": "..."}},
      "possible_reasons": "..."
    }}
  ],
  "methodological_differences": ["Dataset/metric/assumption difference 1"],
  "overall_note": "Summary distinguishing true contradictions from experimental variation."
}}

Paper excerpts:
{combined_context}
"""
    raw = generate_json(prompt=prompt, system_instruction=system_instruction, temperature=0.15)
    now = datetime.now(timezone.utc)
    record = {
        "user_id": user_id,
        "paper_ids": [p["id"] for p in selected],
        "papers": [{"id": p["id"], "title": p["title"]} for p in selected],
        "findings": raw.get("findings") if isinstance(raw.get("findings"), list) else [],
        "methodological_differences": (
            raw.get("methodological_differences")
            if isinstance(raw.get("methodological_differences"), list)
            else []
        ),
        "overall_note": str(raw.get("overall_note") or ""),
        "created_at": now,
    }
    inserted = db["contradictions"].insert_one(record)
    record["_id"] = inserted.inserted_id

    log_activity(
        db=db,
        user_id=user_id,
        action="contradiction_analysis",
        title=f"Checked contradictions across {len(selected)} papers",
        metadata={"contradiction_id": str(inserted.inserted_id)},
    )
    return _serialize_contradiction(record)


@router.delete("/{record_id}")
def delete_contradiction(
    record_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    if not ObjectId.is_valid(record_id):
        raise HTTPException(status_code=404, detail="Record not found.")
    db = get_database()
    res = db["contradictions"].delete_one(
        {"_id": ObjectId(record_id), "user_id": str(current_user["_id"])}
    )
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Record not found.")
    return {"message": "Contradiction analysis deleted."}
