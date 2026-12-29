from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.security import get_current_user
from app.db.mongo import get_database
from app.schemas.dashboard import (
    ActivityBreakdown,
    ActivityPoint,
    DashboardActivityChartResponse,
    DashboardOverviewResponse,
    DashboardStatsResponse,
    RecentActivityItem,
    RecentPaperItem,
)

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])

# Maps stored action names to chart categories, display labels, and valid frontend routes.
ACTION_METADATA: dict[str, tuple[str, str, str | None]] = {
    "paper_upload": ("uploads", "Paper Upload", "/library"),
    "paper_uploaded": ("uploads", "Paper Upload", "/library"),
    "paper_analysis": ("analyses", "Paper Analysis", "/analysis"),
    "paper_analyzed": ("analyses", "Paper Analysis", "/analysis"),
    "ai_question": ("questions", "AI Question", "/ask-ai"),
    "chat_question": ("questions", "AI Question", "/ask-ai"),
    "paper_comparison": ("comparisons", "Comparison", "/compare"),
    "comparison_completed": ("comparisons", "Comparison", "/compare"),
    "research_saved": ("saved", "Saved Research", "/saved-research"),
    "saved_research": ("saved", "Saved Research", "/saved-research"),
    "proposal_generated": ("other", "Proposal", "/proposals"),
    "research_gap": ("other", "Gap Validation", "/research-gaps"),
    "research_idea": ("other", "Idea Discovery", "/research-ideas"),
    "account_created": ("other", "Account", "/settings"),
    "user_login": ("other", "Sign In", None),
}


def _format_timestamp(value: Any) -> str:
    if isinstance(value, datetime):
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    return str(value) if value else "—"


def _classify_action(action: str) -> tuple[str, str, str | None]:
    normalized = (action or "").strip().lower()
    if normalized in ACTION_METADATA:
        return ACTION_METADATA[normalized]
    label = normalized.replace("_", " ").title() if normalized else "Activity"
    return ("other", label, None)


def _compute_stats(db: Any, user_id: str) -> DashboardStatsResponse:
    # Only count uploaded PDFs (exclude external discovered-only metadata entries if stored).
    total_uploaded = db["papers"].count_documents(
        {"user_id": user_id, "source_type": {"$ne": "discovered"}}
    )

    # Count ONLY papers that have an actual analysis record in `paper_analyses`
    # (never count a paper as analyzed merely because PDF processing completed).
    analyzed_paper_ids = db["paper_analyses"].distinct(
        "paper_id", {"user_id": user_id}
    )
    total_analyzed = len(analyzed_paper_ids)

    saved_insights = db["saved_research"].count_documents({"user_id": user_id})
    total_activities = db["activity_history"].count_documents({"user_id": user_id})

    return DashboardStatsResponse(
        total_uploaded_papers=total_uploaded,
        total_analyzed_papers=total_analyzed,
        saved_insights_count=saved_insights,
        total_activities_count=total_activities,
    )


def _compute_activity_chart(
    db: Any, user_id: str, days: int
) -> DashboardActivityChartResponse:
    today = datetime.now(timezone.utc).date()
    start_dt = datetime.combine(
        today - timedelta(days=days - 1),
        datetime.min.time(),
        tzinfo=timezone.utc,
    )

    docs = list(
        db["activity_history"].find(
            {"user_id": user_id, "created_at": {"$gte": start_dt}},
            {"action": 1, "created_at": 1},
        )
    )

    if not docs:
        return DashboardActivityChartResponse(
            days=days,
            activity_series=[],
            activity_breakdown=ActivityBreakdown(),
        )

    day_totals: Counter[str] = Counter()
    day_categories: dict[str, Counter[str]] = {}
    overall_breakdown: Counter[str] = Counter()

    for doc in docs:
        created = doc.get("created_at")
        if not isinstance(created, datetime):
            continue
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        day_key = created.astimezone(timezone.utc).strftime("%Y-%m-%d")
        category, _label, _path = _classify_action(doc.get("action", ""))

        day_totals[day_key] += 1
        overall_breakdown[category] += 1
        if day_key not in day_categories:
            day_categories[day_key] = Counter()
        day_categories[day_key][category] += 1

    if not day_totals:
        return DashboardActivityChartResponse(
            days=days,
            activity_series=[],
            activity_breakdown=ActivityBreakdown(),
        )

    series: list[ActivityPoint] = []
    for offset in range(days - 1, -1, -1):
        day = today - timedelta(days=offset)
        key = day.strftime("%Y-%m-%d")
        cats = day_categories.get(key, Counter())
        series.append(
            ActivityPoint(
                label=day.strftime("%b %d"),
                date=key,
                count=day_totals.get(key, 0),
                uploads=cats.get("uploads", 0),
                analyses=cats.get("analyses", 0),
                questions=cats.get("questions", 0),
                comparisons=cats.get("comparisons", 0),
                saved=cats.get("saved", 0),
                other=cats.get("other", 0),
            )
        )

    breakdown = ActivityBreakdown(
        uploads=overall_breakdown.get("uploads", 0),
        analyses=overall_breakdown.get("analyses", 0),
        questions=overall_breakdown.get("questions", 0),
        comparisons=overall_breakdown.get("comparisons", 0),
        saved=overall_breakdown.get("saved", 0),
        other=overall_breakdown.get("other", 0),
    )

    return DashboardActivityChartResponse(
        days=days,
        activity_series=series,
        activity_breakdown=breakdown,
    )


def _fetch_recent_papers(db: Any, user_id: str, limit: int = 5) -> list[RecentPaperItem]:
    docs = list(
        db["papers"]
        .find(
            {"user_id": user_id, "source_type": {"$ne": "discovered"}},
            {"title": 1, "file_name": 1, "filename": 1, "status": 1, "uploaded_at": 1},
        )
        .sort("uploaded_at", -1)
        .limit(limit)
    )

    return [
        RecentPaperItem(
            id=str(doc["_id"]),
            title=doc.get("title") or "Untitled paper",
            file_name=doc.get("file_name") or doc.get("filename") or "—",
            status=doc.get("status") or "pending",
            uploaded_at=_format_timestamp(doc.get("uploaded_at")),
        )
        for doc in docs
    ]


def _fetch_recent_activities(
    db: Any, user_id: str, limit: int = 8
) -> list[RecentActivityItem]:
    docs = list(
        db["activity_history"]
        .find({"user_id": user_id}, {"action": 1, "title": 1, "created_at": 1})
        .sort("created_at", -1)
        .limit(limit)
    )

    items: list[RecentActivityItem] = []
    for doc in docs:
        action = doc.get("action", "event")
        _category, activity_type, target_path = _classify_action(action)
        items.append(
            RecentActivityItem(
                id=str(doc["_id"]),
                action=action,
                activity_type=activity_type,
                title=doc.get("title") or "Workspace activity",
                timestamp=_format_timestamp(doc.get("created_at")),
                target_path=target_path,
            )
        )
    return items


@router.get("/stats", response_model=DashboardStatsResponse)
def get_dashboard_stats(
    current_user: dict[str, Any] = Depends(get_current_user),
) -> DashboardStatsResponse:
    """Returns real MongoDB counts strictly for the authenticated user."""
    db = get_database()
    return _compute_stats(db, str(current_user["_id"]))


def _validate_days(days: int) -> int:
    if days not in (7, 14, 30):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="days must be 7, 14, or 30.",
        )
    return days


@router.get("/activity-chart", response_model=DashboardActivityChartResponse)
def get_dashboard_activity_chart(
    days: int = Query(default=7),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> DashboardActivityChartResponse:
    """Returns real date-grouped activity counts for the selected window."""
    db = get_database()
    return _compute_activity_chart(db, str(current_user["_id"]), _validate_days(days))


@router.get("/recent-papers", response_model=list[RecentPaperItem])
def get_dashboard_recent_papers(
    limit: int = Query(default=5, ge=1, le=20),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[RecentPaperItem]:
    """Returns the authenticated user's most recently uploaded papers."""
    db = get_database()
    return _fetch_recent_papers(db, str(current_user["_id"]), limit)


@router.get("/recent-activities", response_model=list[RecentActivityItem])
def get_dashboard_recent_activities(
    limit: int = Query(default=8, ge=1, le=30),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[RecentActivityItem]:
    """Returns the authenticated user's most recent recorded activities."""
    db = get_database()
    return _fetch_recent_activities(db, str(current_user["_id"]), limit)


@router.get("", response_model=DashboardOverviewResponse)
def get_dashboard_overview(
    days: int = Query(default=7),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> DashboardOverviewResponse:
    """Combined endpoint returning all real dashboard data for the authenticated user."""
    validated_days = _validate_days(days)
    db = get_database()
    user_id = str(current_user["_id"])

    stats = _compute_stats(db, user_id)
    chart = _compute_activity_chart(db, user_id, validated_days)
    recent_papers = _fetch_recent_papers(db, user_id, limit=5)
    recent_activities = _fetch_recent_activities(db, user_id, limit=8)

    return DashboardOverviewResponse(
        total_uploaded_papers=stats.total_uploaded_papers,
        total_analyzed_papers=stats.total_analyzed_papers,
        saved_insights_count=stats.saved_insights_count,
        total_activities_count=stats.total_activities_count,
        days=chart.days,
        activity_series=chart.activity_series,
        activity_breakdown=chart.activity_breakdown,
        recent_papers=recent_papers,
        recent_activities=recent_activities,
    )
