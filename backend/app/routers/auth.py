from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.errors import DuplicateKeyError

from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.db.mongo import get_database
from app.schemas.auth import (
    AuthTokenResponse,
    UserLoginRequest,
    UserPublic,
    UserRegisterRequest,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def _serialize_user(user_doc: dict[str, Any]) -> UserPublic:
    return UserPublic(
        id=str(user_doc["_id"]),
        full_name=user_doc["full_name"],
        email=user_doc["email"],
        created_at=user_doc["created_at"],
        ai_preferences=user_doc.get("ai_preferences", {}),
    )


@router.post(
    "/register",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
)
def register_user(payload: UserRegisterRequest) -> AuthTokenResponse:
    db = get_database()
    now = datetime.now(timezone.utc)

    user_doc = {
        "full_name": payload.full_name,
        "email": payload.email,
        "password_hash": hash_password(payload.password),
        "ai_preferences": {
            "citation_style": "page_numbers",
            "response_detail": "balanced",
        },
        "created_at": now,
        "updated_at": now,
    }

    try:
        result = db["users"].insert_one(user_doc)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This email is already used.",
        ) from exc

    user_id = str(result.inserted_id)
    user_doc["_id"] = result.inserted_id

    # Record initial real activity event for this user
    db["activity_history"].insert_one(
        {
            "user_id": user_id,
            "action": "account_created",
            "title": "Created ResearchHub AI account",
            "metadata": {},
            "created_at": now,
        }
    )

    token, expires_in = create_access_token(user_id=user_id, email=payload.email)
    return AuthTokenResponse(
        access_token=token,
        expires_in=expires_in,
        user=_serialize_user(user_doc),
    )


@router.post("/login", response_model=AuthTokenResponse)
def login_user(payload: UserLoginRequest) -> AuthTokenResponse:
    db = get_database()
    user_doc = db["users"].find_one({"email": payload.email})

    if not user_doc or not verify_password(payload.password, user_doc.get("password_hash", "")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_id = str(user_doc["_id"])
    now = datetime.now(timezone.utc)
    db["activity_history"].insert_one(
        {
            "user_id": user_id,
            "action": "user_login",
            "title": "Signed in to workspace",
            "metadata": {},
            "created_at": now,
        }
    )

    token, expires_in = create_access_token(user_id=user_id, email=user_doc["email"])
    return AuthTokenResponse(
        access_token=token,
        expires_in=expires_in,
        user=_serialize_user(user_doc),
    )


@router.get("/me", response_model=UserPublic)
def get_me(current_user: dict[str, Any] = Depends(get_current_user)) -> UserPublic:
    return _serialize_user(current_user)
