from datetime import datetime, timezone
from typing import Any


def log_activity(
    db: Any,
    user_id: str,
    action: str,
    title: str,
    metadata: dict[str, Any] | None = None,
) -> None:
    """Writes a real user activity event to `activity_history`."""
    db["activity_history"].insert_one(
        {
            "user_id": user_id,
            "action": action,
            "title": title,
            "metadata": metadata or {},
            "created_at": datetime.now(timezone.utc),
        }
    )


def format_utc_ts(value: Any) -> str:
    if isinstance(value, datetime):
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    return str(value) if value else ""


def build_paper_context(
    db: Any,
    user_id: str,
    paper_id: str,
    paper_title: str,
    max_chars: int = 18000,
) -> tuple[str, list[int]]:
    """Loads extracted chunks from MongoDB ordered by page & chunk index."""
    chunks = list(
        db["paper_chunks"]
        .find(
            {"user_id": user_id, "paper_id": paper_id},
            {"page_number": 1, "text": 1, "chunk_index": 1},
        )
        .sort("chunk_index", 1)
    )
    parts: list[str] = []
    pages_seen: list[int] = []
    total = 0

    for chunk in chunks:
        page_num = int(chunk.get("page_number", 0))
        text = (chunk.get("text") or "").strip()
        if not text:
            continue
        snippet = f"[Paper: {paper_title} | Page {page_num}]\n{text}\n"
        if total + len(snippet) > max_chars:
            break
        parts.append(snippet)
        total += len(snippet)
        if page_num and page_num not in pages_seen:
            pages_seen.append(page_num)

    return "\n".join(parts), pages_seen
