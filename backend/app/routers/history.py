from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, Query

from app.core.security import get_current_user
from app.db.mongo import get_database
from app.routers.dashboard import _classify_action
from app.utils.activity import format_utc_ts

router = APIRouter(prefix="/api/history", tags=["History"])


@router.get("")
def list_activity_history(
    action: str | None = Query(default=None),
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=200),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[dict[str, Any]]:
    """Returns real chronological activity history strictly for the authenticated user."""
    db = get_database()
    query: dict[str, Any] = {"user_id": str(current_user["_id"])}

    if action and action != "all":
        query["action"] = action

    time_filter: dict[str, datetime] = {}
    if date_from:
        try:
            dt = datetime.fromisoformat(date_from).replace(tzinfo=timezone.utc)
            time_filter["$gte"] = dt
        except ValueError:
            pass
    if date_to:
        try:
            dt = datetime.fromisoformat(date_to).replace(
                hour=23, minute=59, second=59, tzinfo=timezone.utc
            )
            time_filter["$lte"] = dt
        except ValueError:
            pass
    if time_filter:
        query["created_at"] = time_filter

    docs = list(
        db["activity_history"].find(query).sort("created_at", -1).limit(limit)
    )

    items: list[dict[str, Any]] = []
    for doc in docs:
        act = doc.get("action") or "event"
        _cat, label, target_path = _classify_action(act)
        items.append(
            {
                "id": str(doc["_id"]),
                "action": act,
                "activity_type": label,
                "title": doc.get("title") or "Workspace activity",
                "metadata": doc.get("metadata") or {},
                "target_path": target_path,
                "timestamp": format_utc_ts(doc.get("created_at")),
            }
        )
    return items
