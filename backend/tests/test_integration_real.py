"""Real integration tests against MongoDB Atlas (`researchhub_ai_test`),
PyMuPDF, CPU SentenceTransformers, persistent FAISS, and Gemini API.

SAFETY GUARANTEE:
  - Strictly uses database `researchhub_ai_test` (NEVER touches `researchhub_ai`).
  - Cleans up only records and files it creates during the test run.
  - Opt-in so regular `python -m pytest` stays fast and offline-safe.

Run in PowerShell (from D:\\ResearchHub-AI\\backend with venv activated):
    $env:RUN_REAL_INTEGRATION_TESTS="1"
    python -m pytest tests/test_integration_real.py -v
"""

import os
import shutil
from datetime import datetime, timezone
from pathlib import Path

import pytest
from bson import ObjectId
from pymongo import MongoClient

from app.ai.embeddings import generate_embeddings
from app.ai.gemini_client import generate_json
from app.ai.vector_store import add_user_embeddings, search_user_embeddings
from app.core.config import is_gemini_configured, is_mongodb_uri_configured, settings
from app.services.pdf_service import (
    chunk_pages,
    extract_pdf_pages,
    save_user_pdf,
    validate_pdf_bytes,
)

TEST_DB_NAME = "researchhub_ai_test"
RUN_REAL = os.getenv("RUN_REAL_INTEGRATION_TESTS") == "1"

pytestmark = pytest.mark.skipif(
    not RUN_REAL,
    reason="Set RUN_REAL_INTEGRATION_TESTS=1 to run live integration tests.",
)


def test_real_mongodb_atlas_crud_and_isolation():
    assert is_mongodb_uri_configured(), "MONGODB_URI must be configured in backend/.env."
    assert TEST_DB_NAME == "researchhub_ai_test"
    assert TEST_DB_NAME != settings.mongodb_db_name

    client = MongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=5000)
    db = client[TEST_DB_NAME]
    user_a = str(ObjectId())
    user_b = str(ObjectId())
    inserted_id = None

    try:
        client.admin.command("ping")
        # Create
        res = db["papers"].insert_one(
            {
                "user_id": user_a,
                "title": "Integration Test Paper",
                "file_name": "integration.pdf",
                "status": "processing",
                "uploaded_at": datetime.now(timezone.utc),
            }
        )
        inserted_id = res.inserted_id

        # Read (owner succeeds, other user blocked)
        assert db["papers"].find_one({"_id": inserted_id, "user_id": user_a}) is not None
        assert db["papers"].find_one({"_id": inserted_id, "user_id": user_b}) is None

        # Update
        db["papers"].update_one(
            {"_id": inserted_id, "user_id": user_a},
            {"$set": {"status": "completed"}},
        )
        updated = db["papers"].find_one({"_id": inserted_id, "user_id": user_a})
        assert updated is not None and updated["status"] == "completed"

        # Delete
        deleted = db["papers"].delete_one({"_id": inserted_id, "user_id": user_a})
        assert deleted.deleted_count == 1
        inserted_id = None
    finally:
        if inserted_id is not None:
            db["papers"].delete_one({"_id": inserted_id})
        client.close()


def test_real_pdf_embeddings_and_faiss_persistence(tmp_path: Path):
    import fitz

    user_id = str(ObjectId())
    paper_id = str(ObjectId())

    doc = fitz.open()
    p1 = doc.new_page()
    p1.insert_text(
        (72, 72),
        "Retrieval-Augmented Generation combines dense FAISS vector search with language models.",
    )
    p2 = doc.new_page()
    p2.insert_text(
        (72, 72),
        "Photosynthesis converts sunlight into chemical energy inside plant chloroplasts.",
    )
    pdf_bytes = doc.tobytes()
    doc.close()

    _safe_name, page_count = validate_pdf_bytes(pdf_bytes, "rag_real.pdf", 5 * 1024 * 1024)
    assert page_count == 2

    upload_root = tmp_path / "uploads"
    vector_root = tmp_path / "vector_db"
    _rel, abs_path = save_user_pdf(pdf_bytes, user_id, upload_root)

    pages, count, _chars = extract_pdf_pages(abs_path)
    assert count == 2
    chunks = chunk_pages(pages, user_id=user_id, paper_id=paper_id)
    assert len(chunks) == 2

    embeddings = generate_embeddings([c["text"] for c in chunks])
    assert embeddings.shape[0] == 2
    assert embeddings.shape[1] > 100

    ids = add_user_embeddings(user_id, embeddings, chunks, base_dir=vector_root)
    assert ids == [0, 1]

    # Reload & search from disk to verify real persistence
    query_vec = generate_embeddings(["How does FAISS retrieval work in RAG?"])[0]
    hits = search_user_embeddings(
        user_id=user_id,
        query_embedding=query_vec,
        paper_ids=[paper_id],
        top_k=2,
        base_dir=vector_root,
    )
    assert len(hits) == 2
    assert hits[0]["page_number"] == 1  # RAG page must rank #1

    shutil.rmtree(upload_root, ignore_errors=True)
    shutil.rmtree(vector_root, ignore_errors=True)


def test_real_gemini_structured_json():
    if not is_gemini_configured():
        pytest.skip("GEMINI_API_KEY is not configured in backend/.env.")

    result = generate_json(
        prompt='Return JSON: {"status": "ok", "topic": "RAG"}',
        system_instruction="Return only valid JSON matching the requested schema.",
        temperature=0.0,
    )
    assert result.get("status") == "ok"
