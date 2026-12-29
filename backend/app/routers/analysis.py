from datetime import datetime, timezone
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.ai.gemini_client import generate_json, preference_instruction
from app.core.security import get_current_user
from app.db.mongo import get_database
from app.utils.activity import build_paper_context, format_utc_ts, log_activity

router = APIRouter(prefix="/api/analysis", tags=["Paper Analysis"])

ANALYSIS_SECTIONS = [
    ("abstract_summary", "Abstract Summary"),
    ("research_problem", "Research Problem"),
    ("research_objectives", "Research Objectives"),
    ("methodology", "Methodology"),
    ("algorithms_used", "Algorithms Used"),
    ("dataset_details", "Dataset Details"),
    ("experimental_setup", "Experimental Setup"),
    ("results_and_findings", "Results and Findings"),
    ("limitations", "Limitations"),
    ("future_scope", "Future Scope"),
]


class RunAnalysisRequest(BaseModel):
    paper_id: str


def _serialize_analysis(doc: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "paper_id": doc.get("paper_id"),
        "paper_title": doc.get("paper_title") or "Untitled Paper",
        "file_name": doc.get("file_name") or "",
        "sections": doc.get("sections") or {},
        "source_pages": doc.get("source_pages") or [],
        "evidence_note": doc.get("evidence_note") or "",
        "created_at": format_utc_ts(doc.get("created_at")),
    }


@router.get("")
def list_analyses(
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[dict[str, Any]]:
    db = get_database()
    user_id = str(current_user["_id"])
    docs = list(
        db["paper_analyses"]
        .find({"user_id": user_id})
        .sort("created_at", -1)
        .limit(50)
    )
    return [_serialize_analysis(doc) for doc in docs]


@router.get("/{analysis_id}")
def get_analysis(
    analysis_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    if not ObjectId.is_valid(analysis_id):
        raise HTTPException(status_code=404, detail="Analysis not found.")
    db = get_database()
    user_id = str(current_user["_id"])
    doc = db["paper_analyses"].find_one(
        {"_id": ObjectId(analysis_id), "user_id": user_id}
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Analysis not found.")
    return _serialize_analysis(doc)


@router.post("/run", status_code=status.HTTP_201_CREATED)
def run_paper_analysis(
    payload: RunAnalysisRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    if not ObjectId.is_valid(payload.paper_id):
        raise HTTPException(status_code=400, detail="Invalid paper ID.")

    db = get_database()
    user_id = str(current_user["_id"])
    paper = db["papers"].find_one(
        {"_id": ObjectId(payload.paper_id), "user_id": user_id}
    )
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found.")

    if paper.get("status") == "ocr_required":
        raise HTTPException(
            status_code=400,
            detail="This PDF requires OCR before analysis. Upload a text-based PDF.",
        )

    paper_title = paper.get("title") or paper.get("file_name") or "Untitled Paper"
    context, pages_seen = build_paper_context(
        db=db,
        user_id=user_id,
        paper_id=payload.paper_id,
        paper_title=paper_title,
        max_chars=22000,
    )
    if not context.strip():
        raise HTTPException(
            status_code=400,
            detail="No extracted text chunks are available for this paper yet. Ensure PDF processing completed.",
        )

    schema_lines = "\n".join(
        f'  "{key}": {{"content": "...", "pages": [1, 2], "found": true}}'
        for key, _label in ANALYSIS_SECTIONS
    )
    system_instruction = (
        "You are ResearchHub AI, an evidence-first academic paper analyzer. "
        "ONLY use facts directly supported by the provided paper text chunks. "
        "Never invent numbers, datasets, algorithms, or page numbers. "
        "If a section is not present in the excerpts, set found=false and content="
        '"Not clearly specified in the extracted paper text." '
        f"{preference_instruction(current_user.get('ai_preferences'))}"
    )
    prompt = f"""Analyze the following research paper strictly from the provided page-tagged excerpts.

Return a single JSON object with EXACTLY these keys:
{{
{schema_lines}
}}

Paper excerpts:
{context}
"""

    raw = generate_json(prompt=prompt, system_instruction=system_instruction, temperature=0.1)

    sections: dict[str, Any] = {}
    for key, label in ANALYSIS_SECTIONS:
        item = raw.get(key)
        if isinstance(item, dict):
            pages = [
                int(p) for p in (item.get("pages") or []) if isinstance(p, (int, float))
            ]
            sections[key] = {
                "label": label,
                "content": str(item.get("content") or "Not clearly specified in the extracted paper text.").strip(),
                "pages": sorted(set(pages)),
                "found": bool(item.get("found", True)),
            }
        else:
            content = str(item).strip() if item else "Not clearly specified in the extracted paper text."
            sections[key] = {
                "label": label,
                "content": content,
                "pages": [],
                "found": bool(item),
            }

    now = datetime.now(timezone.utc)
    doc = {
        "user_id": user_id,
        "paper_id": payload.paper_id,
        "paper_title": paper_title,
        "file_name": paper.get("file_name") or "",
        "sections": sections,
        "source_pages": pages_seen,
        "evidence_note": (
            f"Generated strictly from {len(pages_seen)} extracted page(s) of the uploaded PDF. "
            "Verify critical numbers against the original paper."
        ),
        "created_at": now,
    }
    inserted = db["paper_analyses"].insert_one(doc)
    doc["_id"] = inserted.inserted_id

    log_activity(
        db=db,
        user_id=user_id,
        action="paper_analyzed",
        title=f"Analyzed {paper_title}",
        metadata={"paper_id": payload.paper_id, "analysis_id": str(inserted.inserted_id)},
    )
    return _serialize_analysis(doc)


@router.delete("/{analysis_id}")
def delete_analysis(
    analysis_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    if not ObjectId.is_valid(analysis_id):
        raise HTTPException(status_code=404, detail="Analysis not found.")
    db = get_database()
    user_id = str(current_user["_id"])
    res = db["paper_analyses"].delete_one(
        {"_id": ObjectId(analysis_id), "user_id": user_id}
    )
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Analysis not found.")
    return {"message": "Analysis deleted."}
