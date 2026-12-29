"""Basic Phase 3 smoke tests for health, security, and auth protection.

Run from D:\\ResearchHub-AI\\backend with venv activated:
    python -m pytest
"""

from fastapi.testclient import TestClient

from app.core.security import hash_password, verify_password
from app.main import app

client = TestClient(app)


def test_root_endpoint():
    response = client.get("/")
    assert response.status_code == 200
    body = response.json()
    assert body["name"] == "ResearchHub AI"
    assert "health" in body


def test_health_endpoint_structure():
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["database"] in {"connected", "disconnected"}
    assert "env_file_exists" in body
    assert "jwt_configured" in body


def test_dashboard_requires_authentication():
    response = client.get("/api/dashboard")
    assert response.status_code == 401


def test_me_requires_authentication():
    response = client.get("/api/auth/me")
    assert response.status_code == 401


def test_bcrypt_password_hashing():
    raw = "StrongPass123!"
    hashed = hash_password(raw)
    assert hashed != raw
    assert hashed.startswith(("$2a$", "$2b$", "$2y$"))
    assert verify_password(raw, hashed) is True
    assert verify_password("WrongPass123!", hashed) is False
