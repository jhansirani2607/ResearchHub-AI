"""Tests for Phase 4 Upload Papers module (validation, extraction, chunking, FAISS, isolation).

Uses temporary directories and an in-memory fake DB ONLY inside tests.
Run from D:\\ResearchHub-AI\\backend with venv activated:
    python -m pytest
"""

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import fitz
import numpy as np
import pytest
from bson import ObjectId
from fastapi.testclient import TestClient

from app.ai import vector_store
from app.core.security import get_current_user
from app.main import app
from app.routers import papers as papers_router
from app.services import upload_pipeline
from app.services.pdf_service import (
    PdfValidationError,
    chunk_pages,
    extract_pdf_pages,
    is_scanned_pdf,
    sanitize_original_filename,
    save_user_pdf,
    validate_pdf_bytes,
)


def _make_text_pdf_bytes(page_texts: list[str]) -> bytes:
    doc = fitz.open()
    for text in page_texts:
        page = doc.new_page()
        if text:
            page.insert_text((72, 72), text)
    data = doc.tobytes()
    doc.close()
    return data


def _matches(doc: dict[str, Any], query: dict[str, Any]) -> bool:
    for key, expected in query.items():
        actual = doc.get(key)
        if isinstance(expected, dict):
            if "$ne" in expected and actual == expected["$ne"]:
                return False
        else:
            if actual != expected:
                return False
    return True


class _FakeCollection:
    def __init__(self):
        self.docs: list[dict[str, Any]] = []

    def insert_one(self, doc: dict[str, Any]):
        new_doc = dict(doc)
        new_doc.setdefault("_id", ObjectId())
        self.docs.append(new_doc)

        class _Res:
            inserted_id = new_doc["_id"]

        return _Res()

    def insert_many(self, docs: list[dict[str, Any]]):
        for doc in docs:
            self.insert_one(doc)

    def delete_many(self, query: dict[str, Any]):
        self.docs = [d for d in self.docs if not _matches(d, query)]

    def update_one(self, query: dict[str, Any], update: dict[str, Any]):
        for doc in self.docs:
            if _matches(doc, query):
                if "$set" in update:
                    doc.update(update["$set"])
                return

    def find_one(
        self, query: dict[str, Any], projection: dict[str, Any] | None = None
    ) -> dict[str, Any] | None:
        for doc in self.docs:
            if _matches(doc, query):
                result = dict(doc)
                if projection:
                    for key, flag in projection.items():
                        if flag == 0:
                            result.pop(key, None)
                return result
        return None


class _FakeDB:
    def __init__(self):
        self._cols: dict[str, _FakeCollection] = {}

    def __getitem__(self, name: str) -> _FakeCollection:
        return self._cols.setdefault(name, _FakeCollection())


def test_papers_endpoints_require_authentication():
    app.dependency_overrides.clear()
    client = TestClient(app)
    assert client.post("/api/papers/upload").status_code == 401
    assert client.get("/api/papers/uploads").status_code == 401
    fake_id = str(ObjectId())
    assert client.get(f"/api/papers/{fake_id}").status_code == 401
    assert client.get(f"/api/papers/{fake_id}/status").status_code == 401


def test_sanitize_filename_prevents_path_traversal():
    assert sanitize_original_filename("../../etc/secret.pdf") == "secret.pdf"
    assert sanitize_original_filename(r"C:\Users\demo\paper 1.pdf") == "paper 1.pdf"
    assert sanitize_original_filename("bad\x00name?.pdf") == "badname_.pdf"


def test_validate_pdf_rejects_invalid_files():
    max_bytes = 2 * 1024 * 1024

    with pytest.raises(PdfValidationError):
        validate_pdf_bytes(b"%PDF-1.4", "notes.txt", max_bytes)

    with pytest.raises(PdfValidationError):
        validate_pdf_bytes(b"", "empty.pdf", max_bytes)

    with pytest.raises(PdfValidationError):
        validate_pdf_bytes(b"not a real pdf", "fake.pdf", max_bytes)

    with pytest.raises(PdfValidationError):
        validate_pdf_bytes(b"%PDF-1.4 corrupted garbage", "broken.pdf", max_bytes)

    oversized = _make_text_pdf_bytes(["Hello world"])
    with pytest.raises(PdfValidationError):
        validate_pdf_bytes(oversized, "big.pdf", max_size_bytes=10)


def test_extract_chunk_and_save_pdf_preserves_pages(tmp_path: Path):
    user_id = str(ObjectId())
    paper_id = str(ObjectId())

    pdf_bytes = _make_text_pdf_bytes(
        [
            "Page one introduces the transformer architecture and attention mechanism. " * 20,
            "Page two reports experimental benchmarks and accuracy metrics on datasets. " * 10,
        ]
    )

    safe_name, page_count = validate_pdf_bytes(pdf_bytes, "my_paper.pdf", 5 * 1024 * 1024)
    assert safe_name == "my_paper.pdf"
    assert page_count == 2

    rel_path, abs_path = save_user_pdf(pdf_bytes, user_id, tmp_path / "uploads")
    assert rel_path.startswith(f"{user_id}/")
    assert abs_path.exists()
    assert abs_path.name != "my_paper.pdf"  # stored under UUID name

    pages, count, total_chars = extract_pdf_pages(abs_path)
    assert count == 2
    assert total_chars > 100
    assert not is_scanned_pdf(count, total_chars)
    assert pages[0]["page_number"] == 1
    assert pages[1]["page_number"] == 2

    chunks = chunk_pages(pages, user_id=user_id, paper_id=paper_id)
    assert len(chunks) >= 2
    assert chunks[0]["user_id"] == user_id
    assert chunks[0]["paper_id"] == paper_id
    assert chunks[0]["page_number"] == 1
    assert any(c["page_number"] == 2 for c in chunks)
    assert all(c["chunk_id"].startswith(f"{paper_id}_p") for c in chunks)


def test_scanned_pdf_pipeline_marks_ocr_required(tmp_path: Path, monkeypatch):
    user_id = str(ObjectId())
    fake_db = _FakeDB()
    monkeypatch.setattr(upload_pipeline, "get_database", lambda: fake_db)

    blank_pdf = _make_text_pdf_bytes(["", ""])
    _, abs_path = save_user_pdf(blank_pdf, user_id, tmp_path / "uploads")

    inserted = fake_db["papers"].insert_one(
        {
            "user_id": user_id,
            "title": "Scanned Doc",
            "file_name": "scanned.pdf",
            "status": "processing",
            "uploaded_at": datetime.now(timezone.utc),
        }
    )
    paper_id = str(inserted.inserted_id)

    upload_pipeline.process_uploaded_paper(
        paper_id=paper_id,
        user_id=user_id,
        file_path=abs_path,
        original_filename="scanned.pdf",
    )

    doc = fake_db["papers"].find_one({"_id": inserted.inserted_id})
    assert doc is not None
    assert doc["status"] == "ocr_required"
    assert doc["chunk_count"] == 0
    assert doc["faiss_indexed"] is False
    assert "OCR" in doc["error_message"]
    assert fake_db["paper_chunks"].docs == []


def test_full_pipeline_persists_per_user_faiss_and_chunks(tmp_path: Path, monkeypatch):
    user_a = str(ObjectId())
    user_b = str(ObjectId())
    fake_db = _FakeDB()
    faiss_root = tmp_path / "faiss_indexes"

    monkeypatch.setattr(upload_pipeline, "get_database", lambda: fake_db)
    monkeypatch.setattr(
        upload_pipeline,
        "generate_embeddings",
        lambda texts: np.ones((len(texts), 8), dtype=np.float32) / np.sqrt(8),
    )

    orig_add = vector_store.add_user_embeddings

    def _patched_add(user_id, embeddings, chunk_records):
        return orig_add(user_id, embeddings, chunk_records, base_dir=faiss_root)

    monkeypatch.setattr(upload_pipeline, "add_user_embeddings", _patched_add)

    pdf_bytes = _make_text_pdf_bytes(
        ["Scientific research content about neural networks and RAG systems on page one."]
    )
    _, abs_path = save_user_pdf(pdf_bytes, user_a, tmp_path / "uploads")

    inserted = fake_db["papers"].insert_one(
        {
            "user_id": user_a,
            "title": "Neural RAG Paper",
            "file_name": "rag.pdf",
            "status": "processing",
            "uploaded_at": datetime.now(timezone.utc),
        }
    )
    paper_id = str(inserted.inserted_id)

    upload_pipeline.process_uploaded_paper(
        paper_id=paper_id,
        user_id=user_a,
        file_path=abs_path,
        original_filename="rag.pdf",
    )

    doc = fake_db["papers"].find_one({"_id": inserted.inserted_id})
    assert doc is not None
    assert doc["status"] == "completed"
    assert doc["faiss_indexed"] is True
    assert doc["chunk_count"] >= 1
    assert len(fake_db["paper_chunks"].docs) == doc["chunk_count"]
    assert fake_db["activity_history"].docs[0]["action"] == "paper_uploaded"

    # Verify FAISS separation between users
    stats_a = vector_store.get_user_index_stats(user_a, base_dir=faiss_root)
    stats_b = vector_store.get_user_index_stats(user_b, base_dir=faiss_root)
    assert stats_a["exists"] is True
    assert stats_a["vector_count"] == doc["chunk_count"]
    assert stats_b["exists"] is False


def test_pipeline_marks_failed_if_embeddings_error(tmp_path: Path, monkeypatch):
    user_id = str(ObjectId())
    fake_db = _FakeDB()
    monkeypatch.setattr(upload_pipeline, "get_database", lambda: fake_db)

    def _boom(_texts):
        raise RuntimeError("Embedding model unavailable.")

    monkeypatch.setattr(upload_pipeline, "generate_embeddings", _boom)

    pdf_bytes = _make_text_pdf_bytes(
        ["Some extractable scientific content long enough to pass scanned check."]
    )
    _, abs_path = save_user_pdf(pdf_bytes, user_id, tmp_path / "uploads")

    inserted = fake_db["papers"].insert_one(
        {
            "user_id": user_id,
            "title": "Failure Case",
            "file_name": "fail.pdf",
            "status": "processing",
            "uploaded_at": datetime.now(timezone.utc),
        }
    )
    paper_id = str(inserted.inserted_id)

    upload_pipeline.process_uploaded_paper(
        paper_id=paper_id,
        user_id=user_id,
        file_path=abs_path,
        original_filename="fail.pdf",
    )

    doc = fake_db["papers"].find_one({"_id": inserted.inserted_id})
    assert doc is not None
    assert doc["status"] == "failed"
    assert doc["faiss_indexed"] is False
    assert "Embedding model unavailable" in doc["error_message"]


def test_user_cannot_read_another_users_paper(monkeypatch):
    user_a = str(ObjectId())
    user_b = str(ObjectId())
    fake_db = _FakeDB()
    inserted = fake_db["papers"].insert_one(
        {
            "user_id": user_a,
            "title": "User A Private Paper",
            "file_name": "private.pdf",
            "status": "completed",
            "uploaded_at": datetime.now(timezone.utc),
        }
    )
    paper_id = str(inserted.inserted_id)

    monkeypatch.setattr(papers_router, "get_database", lambda: fake_db)
    app.dependency_overrides[get_current_user] = lambda: {
        "_id": ObjectId(user_b),
        "full_name": "User B",
        "email": "b@example.com",
    }

    try:
        client = TestClient(app)
        assert client.get(f"/api/papers/{paper_id}").status_code == 404
        assert client.get(f"/api/papers/{paper_id}/status").status_code == 404
    finally:
        app.dependency_overrides.clear()
