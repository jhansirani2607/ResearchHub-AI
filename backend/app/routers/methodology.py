from datetime import datetime, timezone
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.ai.gemini_client import generate_json, preference_instruction
from app.core.security import get_current_user
from app.db.mongo import get_database
from app.utils.activity import format_utc_ts, log_activity

router = APIRouter(prefix="/api/methodology", tags=["Methodology & Feasibility"])


class MethodologyRequest(BaseModel):
    idea_title: str = Field(..., min_length=3, max_length=250)
    idea_description: str = Field(default="", max_length=2500)


def _serialize_report(doc: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "idea_title": doc.get("idea_title") or "",
        "idea_description": doc.get("idea_description") or "",
        "recommended_algorithms": doc.get("recommended_algorithms") or [],
        "public_datasets": doc.get("public_datasets") or [],
        "tools_and_technologies": doc.get("tools_and_technologies") or [],
        "difficulty": doc.get("difficulty") or "Moderate",
        "required_resources": doc.get("required_resources") or [],
        "technical_challenges": doc.get("technical_challenges") or [],
        "feasibility_analysis": doc.get("feasibility_analysis") or "",
        "roadmap": doc.get("roadmap") or [],
        "created_at": format_utc_ts(doc.get("created_at")),
    }


@router.get("")
def list_methodology_reports(
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[dict[str, Any]]:
    db = get_database()
    docs = list(
        db["methodology_reports"]
        .find({"user_id": str(current_user["_id"])})
        .sort("created_at", -1)
        .limit(40)
    )
    return [_serialize_report(doc) for doc in docs]


@router.post("/generate", status_code=status.HTTP_201_CREATED)
def generate_methodology_report(
    payload: MethodologyRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    db = get_database()
    user_id = str(current_user["_id"])

    system_instruction = (
        "You are ResearchHub AI designing practical implementation methodologies and feasibility evaluations "
        "for B.Tech CSE final-year research projects. Label estimates clearly as planning guidance. "
        f"{preference_instruction(current_user.get('ai_preferences'))}"
    )
    prompt = f"""Evaluate feasibility and design a methodology for this research idea:
Title: {payload.idea_title.strip()}
Description: {payload.idea_description.strip() or "(Not provided)"}

Return JSON:
{{
  "recommended_algorithms": [{{"name": "...", "why": "..."}}],
  "public_datasets": [{{"name": "...", "purpose": "...", "notes": "..."}}],
  "tools_and_technologies": ["Python", "FastAPI", "..."],
  "difficulty": "Beginner-Friendly" | "Moderate" | "Challenging" | "Advanced",
  "required_resources": ["Hardware/data/time requirement"],
  "technical_challenges": ["Challenge and mitigation"],
  "feasibility_analysis": "Honest assessment for a student team.",
  "roadmap": [{{"step": 1, "phase": "...", "tasks": "...", "estimated_duration": "..."}}]
}}"""

    raw = generate_json(prompt=prompt, system_instruction=system_instruction, temperature=0.3)
    now = datetime.now(timezone.utc)
    record = {
        "user_id": user_id,
        "idea_title": payload.idea_title.strip(),
        "idea_description": payload.idea_description.strip(),
        "recommended_algorithms": raw.get("recommended_algorithms") if isinstance(raw.get("recommended_algorithms"), list) else [],
        "public_datasets": raw.get("public_datasets") if isinstance(raw.get("public_datasets"), list) else [],
        "tools_and_technologies": raw.get("tools_and_technologies") if isinstance(raw.get("tools_and_technologies"), list) else [],
        "difficulty": str(raw.get("difficulty") or "Moderate"),
        "required_resources": raw.get("required_resources") if isinstance(raw.get("required_resources"), list) else [],
        "technical_challenges": raw.get("technical_challenges") if isinstance(raw.get("technical_challenges"), list) else [],
        "feasibility_analysis": str(raw.get("feasibility_analysis") or ""),
        "roadmap": raw.get("roadmap") if isinstance(raw.get("roadmap"), list) else [],
        "created_at": now,
    }
    inserted = db["methodology_reports"].insert_one(record)
    record["_id"] = inserted.inserted_id

    log_activity(
        db=db,
        user_id=user_id,
        action="methodology_report",
        title=f"Methodology report: {payload.idea_title[:55]}",
        metadata={"report_id": str(inserted.inserted_id)},
    )
    return _serialize_report(record)


@router.delete("/{report_id}")
def delete_methodology_report(
    report_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    if not ObjectId.is_valid(report_id):
        raise HTTPException(status_code=404, detail="Report not found.")
    db = get_database()
    res = db["methodology_reports"].delete_one(
        {"_id": ObjectId(report_id), "user_id": str(current_user["_id"])}
    )
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Report not found.")
    return {"message": "Methodology report deleted."}
