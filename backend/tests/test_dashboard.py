"""Tests for the Dashboard Module endpoints, rules, and user isolation.

Uses an in-memory fake MongoDB ONLY inside tests (zero mock data in app code).
Run from D:\\ResearchHub-AI\\backend with venv activated:
    python -m pytest
"""

from datetime import datetime, timedelta, timezone
from typing import Any

from bson import ObjectId
from fastapi.testclient import TestClient

from app.core.security import get_current_user
from app.main import app
from app.routers import dashboard as dashboard_router


class _FakeCursor:
    def __init__(self, docs: list[dict[str, Any]]):
        self._docs = list(docs)

    def sort(self, field: str, direction: int) -> "_FakeCursor":
        reverse = direction < 0
        self._docs.sort(
            key=lambda d: d.get(field) or datetime.min.replace(tzinfo=timezone.utc),
            reverse=reverse,
        )
        return self

    def limit(self, count: int) -> "_FakeCursor":
        self._docs = self._docs[:count]
        return self

    def __iter__(self):
        return iter(self._docs)


def _matches(doc: dict[str, Any], query: dict[str, Any]) -> bool:
    for key, expected in query.items():
        actual = doc.get(key)
        if isinstance(expected, dict):
            if "$ne" in expected and actual == expected["$ne"]:
                return False
            if "$gte" in expected:
                if actual is None or actual < expected["$gte"]:
                    return False
        else:
            if actual != expected:
                return False
    return True


class _FakeCollection:
    def __init__(self, docs: list[dict[str, Any]] | None = None):
        self.docs = list(docs or [])

    def count_documents(self, query: dict[str, Any]) -> int:
        return sum(1 for doc in self.docs if _matches(doc, query))

    def distinct(self, field: str, query: dict[str, Any]) -> list[Any]:
        seen: list[Any] = []
        for doc in self.docs:
            if _matches(doc, query):
                val = doc.get(field)
                if val is not None and val not in seen:
                    seen.append(val)
        return seen

    def find(
        self, query: dict[str, Any], _projection: dict[str, Any] | None = None
    ) -> _FakeCursor:
        return _FakeCursor([doc for doc in self.docs if _matches(doc, query)])


class _FakeDatabase:
    def __init__(self, collections: dict[str, list[dict[str, Any]]]):
        self._collections = {
            name: _FakeCollection(docs) for name, docs in collections.items()
        }

    def __getitem__(self, name: str) -> _FakeCollection:
        return self._collections.setdefault(name, _FakeCollection())


def _override_user(user_id: str, full_name: str = "Test User", email: str = "test@example.com"):
    def _dep():
        return {
            "_id": ObjectId(user_id),
            "full_name": full_name,
            "email": email,
        }

    return _dep


def test_all_dashboard_endpoints_require_auth():
    app.dependency_overrides.clear()
    client = TestClient(app)
    for path in (
        "/api/dashboard",
        "/api/dashboard/stats",
        "/api/dashboard/activity-chart",
        "/api/dashboard/recent-papers",
        "/api/dashboard/recent-activities",
    ):
        response = client.get(path)
        assert response.status_code == 401, f"Expected 401 for {path}"


def test_dashboard_empty_database_returns_zeros(monkeypatch):
    user_id = str(ObjectId())
    fake_db = _FakeDatabase(
        {
            "papers": [],
            "paper_analyses": [],
            "saved_research": [],
            "activity_history": [],
        }
    )
    monkeypatch.setattr(dashboard_router, "get_database", lambda: fake_db)
    app.dependency_overrides[get_current_user] = _override_user(user_id)

    try:
        client = TestClient(app)
        response = client.get("/api/dashboard?days=7")
        assert response.status_code == 200
        body = response.json()
        assert body["total_uploaded_papers"] == 0
        assert body["total_analyzed_papers"] == 0
        assert body["saved_insights_count"] == 0
        assert body["total_activities_count"] == 0
        assert body["activity_series"] == []
        assert body["recent_papers"] == []
        assert body["recent_activities"] == []
    finally:
        app.dependency_overrides.clear()


def test_dashboard_analyzed_count_uses_analysis_records_and_isolates_users(monkeypatch):
    user_a = str(ObjectId())
    user_b = str(ObjectId())
    now = datetime.now(timezone.utc)

    paper_a1 = str(ObjectId())
    paper_a2 = str(ObjectId())

    fake_db = _FakeDatabase(
        {
            "papers": [
                # User A uploaded PDFs (even if status says "analyzed", no record in paper_analyses for paper_a2!)
                {
                    "_id": ObjectId(paper_a1),
                    "user_id": user_a,
                    "title": "Transformer Survey",
                    "file_name": "transformer_survey.pdf",
                    "status": "processed",
                    "source_type": "uploaded",
                    "uploaded_at": now - timedelta(hours=2),
                },
                {
                    "_id": ObjectId(paper_a2),
                    "user_id": user_a,
                    "title": "Processed Only Paper",
                    "file_name": "processed_only.pdf",
                    "status": "analyzed",
                    "uploaded_at": now - timedelta(days=1),
                },
                # Discovered-only metadata should NOT count as uploaded PDF
                {
                    "_id": ObjectId(),
                    "user_id": user_a,
                    "title": "External arXiv Bookmark",
                    "status": "saved",
                    "source_type": "discovered",
                    "uploaded_at": now,
                },
                # User B's private paper (must NOT leak to User A)
                {
                    "_id": ObjectId(),
                    "user_id": user_b,
                    "title": "User B Secret Paper",
                    "file_name": "secret.pdf",
                    "status": "processed",
                    "source_type": "uploaded",
                    "uploaded_at": now,
                },
            ],
            "paper_analyses": [
                # Re-analyzing the same paper twice must still count as 1 distinct analyzed paper
                {"_id": ObjectId(), "user_id": user_a, "paper_id": paper_a1},
                {"_id": ObjectId(), "user_id": user_a, "paper_id": paper_a1},
                # User B's analysis must NOT leak to User A
                {"_id": ObjectId(), "user_id": user_b, "paper_id": str(ObjectId())},
            ],
            "saved_research": [
                {"_id": ObjectId(), "user_id": user_a, "item_type": "summary"},
                {"_id": ObjectId(), "user_id": user_b, "item_type": "idea"},
            ],
            "activity_history": [
                {
                    "_id": ObjectId(),
                    "user_id": user_a,
                    "action": "paper_uploaded",
                    "title": "Uploaded Transformer Survey",
                    "created_at": now - timedelta(hours=2),
                },
                {
                    "_id": ObjectId(),
                    "user_id": user_a,
                    "action": "paper_analyzed",
                    "title": "Analyzed Transformer Survey",
                    "created_at": now - timedelta(hours=1),
                },
                {
                    "_id": ObjectId(),
                    "user_id": user_a,
                    "action": "ai_question",
                    "title": "Asked about attention heads",
                    "created_at": now - timedelta(days=10),
                },
                {
                    "_id": ObjectId(),
                    "user_id": user_b,
                    "action": "paper_uploaded",
                    "title": "User B private upload",
                    "created_at": now,
                },
            ],
        }
    )

    monkeypatch.setattr(dashboard_router, "get_database", lambda: fake_db)
    app.dependency_overrides[get_current_user] = _override_user(user_a, "Ananya Rao")

    try:
        client = TestClient(app)

        overview = client.get("/api/dashboard?days=7")
        assert overview.status_code == 200
        body = overview.json()

        # Counts strictly reflect User A only
        assert body["total_uploaded_papers"] == 2
        assert body["total_analyzed_papers"] == 1
        assert body["saved_insights_count"] == 1
        assert body["total_activities_count"] == 3

        # Recent papers exclude discovered-only and User B papers
        titles = [p["title"] for p in body["recent_papers"]]
        assert titles == ["Transformer Survey", "Processed Only Paper"]
        assert body["recent_papers"][0]["file_name"] == "transformer_survey.pdf"

        # Recent activities include readable type & target route, excluding User B
        activity_titles = [a["title"] for a in body["recent_activities"]]
        assert "User B private upload" not in activity_titles
        assert body["recent_activities"][0]["activity_type"] == "Paper Analysis"
        assert body["recent_activities"][0]["target_path"] == "/analysis"

        # 7-day chart excludes the 10-day-old question
        assert len(body["activity_series"]) == 7
        assert body["activity_breakdown"]["uploads"] == 1
        assert body["activity_breakdown"]["analyses"] == 1
        assert body["activity_breakdown"]["questions"] == 0

        # 14-day chart includes the 10-day-old question
        chart_14 = client.get("/api/dashboard/activity-chart?days=14")
        assert chart_14.status_code == 200
        c14 = chart_14.json()
        assert len(c14["activity_series"]) == 14
        assert c14["activity_breakdown"]["questions"] == 1

        # Invalid days rejected cleanly
        bad = client.get("/api/dashboard/activity-chart?days=5")
        assert bad.status_code == 422
    finally:
        app.dependency_overrides.clear()
