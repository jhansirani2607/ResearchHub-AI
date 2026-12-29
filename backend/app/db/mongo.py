import logging
from typing import Any

from fastapi import HTTPException, status
from pymongo import MongoClient
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.core.config import is_mongodb_uri_configured, settings

logger = logging.getLogger(__name__)

_client: MongoClient[dict[str, Any]] | None = None
_last_error: str | None = None


def connect_to_mongo() -> bool:
    """Initializes the shared PyMongo client and verifies connectivity with ping."""
    global _client, _last_error

    if not is_mongodb_uri_configured():
        _client = None
        _last_error = (
            "MONGODB_URI is missing or still contains placeholder values in backend/.env."
        )
        logger.warning(_last_error)
        return False

    try:
        client: MongoClient[dict[str, Any]] = MongoClient(
            settings.mongodb_uri,
            serverSelectionTimeoutMS=5000,
        )
        client.admin.command("ping")
        _client = client
        _last_error = None
        logger.info("Connected to MongoDB Atlas database '%s'.", settings.mongodb_db_name)
        return True
    except PyMongoError as exc:
        _client = None
        _last_error = f"MongoDB connection failed: {exc.__class__.__name__}"
        logger.error("MongoDB Atlas connection error: %s", exc)
        return False


def close_mongo_connection() -> None:
    global _client
    if _client is not None:
        _client.close()
        _client = None
        logger.info("Closed MongoDB Atlas connection.")


def get_database() -> Database[dict[str, Any]]:
    """Returns the active MongoDB database or raises HTTP 503 with a clear message."""
    if _client is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=_last_error
            or "Database is not connected. Verify backend/.env and restart the server.",
        )
    return _client[settings.mongodb_db_name]


def check_mongo_health() -> dict[str, Any]:
    """Checks live MongoDB status without leaking credentials."""
    if _client is None:
        return {
            "connected": False,
            "database": settings.mongodb_db_name,
            "detail": _last_error or "Not connected to MongoDB Atlas.",
        }

    try:
        _client.admin.command("ping")
        return {
            "connected": True,
            "database": settings.mongodb_db_name,
            "detail": "Connected to MongoDB Atlas.",
        }
    except PyMongoError as exc:
        return {
            "connected": False,
            "database": settings.mongodb_db_name,
            "detail": f"MongoDB ping failed: {exc.__class__.__name__}",
        }
