from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.core.security import get_current_user, hash_password, verify_password
from app.db.mongo import get_database

router = APIRouter(prefix="/api/settings", tags=["Settings"])


class UpdateProfileRequest(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=100)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=72)
    new_password: str = Field(..., min_length=8, max_length=72)


class UpdatePreferencesRequest(BaseModel):
    response_detail: str = Field(default="balanced")
    citation_style: str = Field(default="page_numbers")


@router.get("/summary")
def get_account_data_summary(
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    db = get_database()
    user_id = str(current_user["_id"])
    return {
        "papers": db["papers"].count_documents({"user_id": user_id}),
        "chunks": db["paper_chunks"].count_documents({"user_id": user_id}),
        "analyses": db["paper_analyses"].count_documents({"user_id": user_id}),
        "conversations": db["conversations"].count_documents({"user_id": user_id}),
        "comparisons": db["comparisons"].count_documents({"user_id": user_id}),
        "saved_research": db["saved_research"].count_documents({"user_id": user_id}),
        "proposals": db["proposals"].count_documents({"user_id": user_id}),
        "activities": db["activity_history"].count_documents({"user_id": user_id}),
    }


@router.put("/profile")
def update_profile(
    payload: UpdateProfileRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    cleaned_name = payload.full_name.strip()
    if not cleaned_name:
        raise HTTPException(status_code=400, detail="Name is required.")

    db = get_database()
    db["users"].update_one(
        {"_id": current_user["_id"]},
        {"$set": {"full_name": cleaned_name, "updated_at": datetime.now(timezone.utc)}},
    )
    updated = db["users"].find_one({"_id": current_user["_id"]}, {"password_hash": 0})
    return {
        "id": str(updated["_id"]),
        "full_name": updated["full_name"],
        "email": updated["email"],
        "created_at": updated["created_at"],
        "ai_preferences": updated.get("ai_preferences", {}),
    }


@router.put("/password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    db = get_database()
    user_doc = db["users"].find_one({"_id": current_user["_id"]})
    if not user_doc or not verify_password(
        payload.current_password, user_doc.get("password_hash", "")
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )

    if len(payload.new_password.encode("utf-8")) > 72:
        raise HTTPException(
            status_code=400, detail="New password must be 72 bytes or fewer."
        )

    db["users"].update_one(
        {"_id": current_user["_id"]},
        {
            "$set": {
                "password_hash": hash_password(payload.new_password),
                "updated_at": datetime.now(timezone.utc),
            }
        },
    )
    return {"message": "Password updated successfully."}


@router.put("/preferences")
def update_ai_preferences(
    payload: UpdatePreferencesRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    if payload.response_detail not in {"concise", "balanced", "detailed"}:
        raise HTTPException(status_code=400, detail="Invalid response_detail option.")
    if payload.citation_style not in {"page_numbers", "minimal"}:
        raise HTTPException(status_code=400, detail="Invalid citation_style option.")

    prefs = {
        "response_detail": payload.response_detail,
        "citation_style": payload.citation_style,
    }
    db = get_database()
    db["users"].update_one(
        {"_id": current_user["_id"]},
        {"$set": {"ai_preferences": prefs, "updated_at": datetime.now(timezone.utc)}},
    )
    return {"message": "Preferences saved.", "ai_preferences": prefs}


@router.delete("/history")
def clear_activity_history(
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    db = get_database()
    res = db["activity_history"].delete_many({"user_id": str(current_user["_id"])})
    return {"message": "Activity history cleared.", "deleted": res.deleted_count}
