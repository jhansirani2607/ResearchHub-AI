import io
from datetime import datetime, timezone
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.ai.gemini_client import generate_json, preference_instruction
from app.core.security import get_current_user
from app.db.mongo import get_database
from app.utils.activity import format_utc_ts, log_activity

router = APIRouter(prefix="/api/proposals", tags=["Proposal Generation"])

PROPOSAL_FIELDS = [
    ("title", "Title"),
    ("abstract", "Abstract"),
    ("problem_statement", "Problem Statement"),
    ("research_objectives", "Research Objectives"),
    ("literature_review", "Literature Review"),
    ("proposed_methodology", "Proposed Methodology"),
    ("expected_outcomes", "Expected Outcomes"),
    ("references", "References"),
]


class GenerateProposalRequest(BaseModel):
    topic: str = Field(..., min_length=3, max_length=250)
    additional_notes: str = Field(default="", max_length=2000)


class UpdateProposalRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=300)
    abstract: str = ""
    problem_statement: str = ""
    research_objectives: str = ""
    literature_review: str = ""
    proposed_methodology: str = ""
    expected_outcomes: str = ""
    references: str = ""


def _serialize_proposal(doc: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "title": doc.get("title") or "Untitled Proposal",
        "abstract": doc.get("abstract") or "",
        "problem_statement": doc.get("problem_statement") or "",
        "research_objectives": doc.get("research_objectives") or "",
        "literature_review": doc.get("literature_review") or "",
        "proposed_methodology": doc.get("proposed_methodology") or "",
        "expected_outcomes": doc.get("expected_outcomes") or "",
        "references": doc.get("references") or "",
        "created_at": format_utc_ts(doc.get("created_at")),
        "updated_at": format_utc_ts(doc.get("updated_at")),
    }


@router.get("")
def list_proposals(
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[dict[str, Any]]:
    db = get_database()
    docs = list(
        db["proposals"]
        .find({"user_id": str(current_user["_id"])})
        .sort("updated_at", -1)
        .limit(40)
    )
    return [_serialize_proposal(doc) for doc in docs]


@router.post("/generate", status_code=status.HTTP_201_CREATED)
def generate_proposal(
    payload: GenerateProposalRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    db = get_database()
    user_id = str(current_user["_id"])
    topic = payload.topic.strip()

    library_papers = list(
        db["papers"].find({"user_id": user_id}, {"title": 1, "authors": 1, "year": 1, "venue": 1}).limit(15)
    )
    refs_context = "\n".join(
        f"- {p.get('title')} ({', '.join(p.get('authors')[:3]) if p.get('authors') else 'Authors unspecified'}, {p.get('year') or 'n.d.'}, {p.get('venue') or ''})"
        for p in library_papers
    ) or "(No papers currently in user's library — use clearly labeled [Reference Placeholder] entries.)"

    system_instruction = (
        "You are ResearchHub AI drafting an editable academic research proposal for a B.Tech CSE project. "
        "NEVER fabricate real author names, DOIs, or journal citations. Only cite papers listed in the "
        "provided library context, or clearly mark '[Citation needed: describe source type]'. "
        f"{preference_instruction(current_user.get('ai_preferences'))}"
    )
    prompt = f"""Draft a structured research proposal for topic: {topic}
Notes: {payload.additional_notes or "(none)"}

Available user library papers:
{refs_context}

Return JSON with plain-text string values for these EXACT keys:
{{
  "title": "...",
  "abstract": "...",
  "problem_statement": "...",
  "research_objectives": "...",
  "literature_review": "...",
  "proposed_methodology": "...",
  "expected_outcomes": "...",
  "references": "..."
}}"""

    raw = generate_json(prompt=prompt, system_instruction=system_instruction, temperature=0.3)
    now = datetime.now(timezone.utc)
    record: dict[str, Any] = {"user_id": user_id, "created_at": now, "updated_at": now}
    for key, _label in PROPOSAL_FIELDS:
        val = raw.get(key)
        if isinstance(val, list):
            val = "\n".join(f"- {item}" for item in val)
        record[key] = str(val or "").strip()
    if not record["title"]:
        record["title"] = topic

    inserted = db["proposals"].insert_one(record)
    record["_id"] = inserted.inserted_id

    log_activity(
        db=db,
        user_id=user_id,
        action="proposal_generated",
        title=f"Generated proposal: {record['title'][:55]}",
        metadata={"proposal_id": str(inserted.inserted_id)},
    )
    return _serialize_proposal(record)


@router.put("/{proposal_id}")
def update_proposal(
    proposal_id: str,
    payload: UpdateProposalRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    if not ObjectId.is_valid(proposal_id):
        raise HTTPException(status_code=404, detail="Proposal not found.")
    db = get_database()
    user_id = str(current_user["_id"])
    updates = {**payload.model_dump(), "updated_at": datetime.now(timezone.utc)}
    res = db["proposals"].update_one(
        {"_id": ObjectId(proposal_id), "user_id": user_id},
        {"$set": updates},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Proposal not found.")
    doc = db["proposals"].find_one({"_id": ObjectId(proposal_id), "user_id": user_id})
    return _serialize_proposal(doc)


@router.delete("/{proposal_id}")
def delete_proposal(
    proposal_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    if not ObjectId.is_valid(proposal_id):
        raise HTTPException(status_code=404, detail="Proposal not found.")
    db = get_database()
    res = db["proposals"].delete_one(
        {"_id": ObjectId(proposal_id), "user_id": str(current_user["_id"])}
    )
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Proposal not found.")
    return {"message": "Proposal deleted."}


@router.get("/{proposal_id}/export/{fmt}")
def export_proposal(
    proposal_id: str,
    fmt: str,
    current_user: dict[str, Any] = Depends(get_current_user),
):
    if fmt not in {"pdf", "docx"}:
        raise HTTPException(status_code=400, detail="Export format must be pdf or docx.")
    if not ObjectId.is_valid(proposal_id):
        raise HTTPException(status_code=404, detail="Proposal not found.")

    db = get_database()
    doc = db["proposals"].find_one(
        {"_id": ObjectId(proposal_id), "user_id": str(current_user["_id"])}
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Proposal not found.")

    safe_slug = "".join(c if c.isalnum() else "_" for c in (doc.get("title") or "proposal")[:40]).strip("_") or "proposal"

    if fmt == "docx":
        try:
            from docx import Document
        except ImportError as exc:
            raise HTTPException(
                status_code=503,
                detail="python-docx is not installed in backend/venv.",
            ) from exc

        word = Document()
        word.add_heading(doc.get("title") or "Research Proposal", level=0)
        for key, label in PROPOSAL_FIELDS[1:]:
            word.add_heading(label, level=1)
            text = (doc.get(key) or "").strip() or "—"
            for para in text.split("\n\n"):
                word.add_paragraph(para.strip())

        buf = io.BytesIO()
        word.save(buf)
        buf.seek(0)
        return StreamingResponse(
            buf,
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={"Content-Disposition": f'attachment; filename="{safe_slug}.docx"'},
        )

    # PDF export via ReportLab
    try:
        from reportlab.lib.pagesizes import letter
        from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
        from reportlab.lib.units import inch
        from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
    except ImportError as exc:
        raise HTTPException(
            status_code=503,
            detail="reportlab is not installed in backend/venv.",
        ) from exc

    buf = io.BytesIO()
    pdf = SimpleDocTemplate(
        buf, pagesize=letter, topMargin=0.8 * inch, bottomMargin=0.8 * inch
    )
    styles = getSampleStyleSheet()
    heading_style = ParagraphStyle(
        "SectionHead", parent=styles["Heading2"], spaceBefore=12, spaceAfter=6
    )
    body_style = ParagraphStyle("Body", parent=styles["BodyText"], leading=15, spaceAfter=6)

    story = [Paragraph(_escape_xml(doc.get("title") or "Research Proposal"), styles["Title"]), Spacer(1, 14)]
    for key, label in PROPOSAL_FIELDS[1:]:
        story.append(Paragraph(label, heading_style))
        text = (doc.get(key) or "").strip() or "—"
        for line in text.split("\n"):
            if line.strip():
                story.append(Paragraph(_escape_xml(line.strip()), body_style))

    pdf.build(story)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_slug}.pdf"'},
    )


def _escape_xml(value: str) -> str:
    return (
        value.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )
