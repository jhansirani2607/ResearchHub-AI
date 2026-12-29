from datetime import datetime, timezone
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.core.security import get_current_user
from app.db.mongo import get_database
from app.utils.activity import format_utc_ts, log_activity

router = APIRouter(prefix="/api/saved-research", tags=["Saved Research"])

VALID_TYPES = {
    "summary",
    "gap",
    "comparison",
    "contradiction",
    "idea",
    "methodology",
    "proposal",
}


class SaveResearchRequest(BaseModel):
    item_type: str
    title: str = Field(..., min_length=2, max_length=250)
    summary: str = Field(default="", max_length=1500)
    content: dict[str, Any] = Field(default_factory=dict)
    source_route: str | None = None


def _serialize_saved(doc: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "item_type": doc.get("item_type") or "summary",
        "title": doc.get("title") or "Saved item",
        "summary": doc.get("summary") or "",
        "content": doc.get("content") or {},
        "source_route": doc.get("source_route"),
        "created_at": format_utc_ts(doc.get("created_at")),
    }


@router.get("")
def list_saved_research(
    q: str | None = Query(default=None, max_length=150),
    item_type: str | None = Query(default=None),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[dict[str, Any]]:
    db = get_database()
    query: dict[str, Any] = {"user_id": str(current_user["_id"])}
    if item_type and item_type != "all":
        query["item_type"] = item_type

    docs = list(db["saved_research"].find(query).sort("created_at", -1).limit(100))
    if q and q.strip():
        needle = q.strip().lower()
        docs = [
            d
            for d in docs
            if needle in (d.get("title") or "").lower()
            or needle in (d.get("summary") or "").lower()
        ]
    return [_serialize_saved(doc) for doc in docs]


@router.post("", status_code=status.HTTP_201_CREATED)
def save_research_item(
    payload: SaveResearchRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    if payload.item_type not in VALID_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"item_type must be one of: {', '.join(sorted(VALID_TYPES))}.",
        )
    db = get_database()
    user_id = str(current_user["_id"])
    now = datetime.now(timezone.utc)
    doc = {
        "user_id": user_id,
        "item_type": payload.item_type,
        "title": payload.title.strip(),
        "summary": payload.summary.strip(),
        "content": payload.content,
        "source_route": payload.source_route,
        "created_at": now,
    }
    inserted = db["saved_research"].insert_one(doc)
    doc["_id"] = inserted.inserted_id

    log_activity(
        db=db,
        user_id=user_id,
        action="research_saved",
        title=f"Saved {payload.item_type}: {payload.title[:50]}",
        metadata={"saved_id": str(inserted.inserted_id), "item_type": payload.item_type},
    )
    return _serialize_saved(doc)


@router.delete("/{item_id}")
def delete_saved_item(
    item_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    if not ObjectId.is_valid(item_id):
        raise HTTPException(status_code=404, detail="Saved item not found.")
    db = get_database()
    res = db["saved_research"].delete_one(
        {"_id": ObjectId(item_id), "user_id": str(current_user["_id"])}
    )
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Saved item not found.")
    return {"message": "Saved item deleted."}
