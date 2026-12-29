import logging
from typing import Any

from pymongo import ASCENDING, DESCENDING
from pymongo.database import Database

logger = logging.getLogger(__name__)


def ensure_indexes(db: Database[dict[str, Any]]) -> None:
    """Creates indexes across all planned ResearchHub AI collections."""
    db["users"].create_index([("email", ASCENDING)], unique=True, name="uniq_users_email")

    db["papers"].create_index(
        [("user_id", ASCENDING), ("uploaded_at", DESCENDING)],
        name="idx_papers_user_uploaded",
    )
    db["papers"].create_index(
        [("user_id", ASCENDING), ("status", ASCENDING)],
        name="idx_papers_user_status",
    )

    db["paper_analyses"].create_index(
        [("user_id", ASCENDING), ("paper_id", ASCENDING)],
        name="idx_analyses_user_paper",
    )

    db["paper_chunks"].create_index(
        [("user_id", ASCENDING), ("paper_id", ASCENDING), ("chunk_index", ASCENDING)],
        name="idx_chunks_user_paper_order",
    )
    db["paper_chunks"].create_index(
        [("user_id", ASCENDING), ("paper_id", ASCENDING), ("chunk_id", ASCENDING)],
        unique=True,
        name="uniq_chunks_user_paper_chunk",
    )

    db["conversations"].create_index(
        [("user_id", ASCENDING), ("updated_at", DESCENDING)],
        name="idx_conversations_user_updated",
    )
    db["messages"].create_index(
        [("user_id", ASCENDING), ("conversation_id", ASCENDING), ("created_at", ASCENDING)],
        name="idx_messages_user_conv_created",
    )

    db["comparisons"].create_index(
        [("user_id", ASCENDING), ("created_at", DESCENDING)],
        name="idx_comparisons_user_created",
    )
    db["research_gaps"].create_index(
        [("user_id", ASCENDING), ("created_at", DESCENDING)],
        name="idx_gaps_user_created",
    )
    db["contradictions"].create_index(
        [("user_id", ASCENDING), ("created_at", DESCENDING)],
        name="idx_contradictions_user_created",
    )
    db["research_ideas"].create_index(
        [("user_id", ASCENDING), ("created_at", DESCENDING)],
        name="idx_ideas_user_created",
    )
    db["methodology_reports"].create_index(
        [("user_id", ASCENDING), ("created_at", DESCENDING)],
        name="idx_methodology_user_created",
    )
    db["research_trends"].create_index(
        [("user_id", ASCENDING), ("created_at", DESCENDING)],
        name="idx_trends_user_created",
    )

    db["saved_research"].create_index(
        [("user_id", ASCENDING), ("created_at", DESCENDING)],
        name="idx_saved_user_created",
    )
    db["saved_research"].create_index(
        [("user_id", ASCENDING), ("item_type", ASCENDING)],
        name="idx_saved_user_type",
    )

    db["proposals"].create_index(
        [("user_id", ASCENDING), ("updated_at", DESCENDING)],
        name="idx_proposals_user_updated",
    )

    db["activity_history"].create_index(
        [("user_id", ASCENDING), ("created_at", DESCENDING)],
        name="idx_activity_user_created",
    )

    logger.info("Verified MongoDB collection indexes.")
