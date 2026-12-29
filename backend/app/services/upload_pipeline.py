import logging
from datetime import datetime, timezone
from pathlib import Path

from bson import ObjectId

from app.ai.embeddings import generate_embeddings
from app.ai.vector_store import add_user_embeddings
from app.core.config import settings
from app.db.mongo import get_database
from app.services.pdf_service import chunk_pages, extract_pdf_pages, is_scanned_pdf

logger = logging.getLogger(__name__)


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def process_uploaded_paper(
    paper_id: str,
    user_id: str,
    file_path: Path,
    original_filename: str,
) -> None:
    """Runs the real PDF -> chunking -> embeddings -> FAISS -> MongoDB pipeline.

    Updates `papers.status` honestly:
      - `ocr_required` if the PDF contains no extractable text
      - `completed` ONLY after extraction, chunking, embeddings, FAISS persistence,
        and MongoDB chunk metadata storage have all succeeded
      - `failed` with a clear message if any step raises an error
    """
    db = get_database()
    object_id = ObjectId(paper_id)

    try:
        db["papers"].update_one(
            {"_id": object_id, "user_id": user_id},
            {"$set": {"status": "processing", "updated_at": _utc_now()}},
        )

        # 1) Page-preserving extraction with PyMuPDF
        pages, page_count, total_chars = extract_pdf_pages(file_path)

        # 2) Detect scanned/image-only PDFs clearly (do not pretend OCR exists)
        if is_scanned_pdf(page_count, total_chars):
            message = (
                "No extractable text found in this PDF. It appears to be a scanned "
                "or image-only document. OCR is required (not yet implemented)."
            )
            now = _utc_now()
            db["papers"].update_one(
                {"_id": object_id, "user_id": user_id},
                {
                    "$set": {
                        "status": "ocr_required",
                        "page_count": page_count,
                        "pages": [
                            {"page_number": p["page_number"], "char_count": p["char_count"]}
                            for p in pages
                        ],
                        "chunk_count": 0,
                        "faiss_indexed": False,
                        "error_message": message,
                        "updated_at": now,
                    }
                },
            )
            return

        # 3) Split cleaned page text into overlapping chunks preserving page numbers
        chunks = chunk_pages(pages, user_id=user_id, paper_id=paper_id)
        if not chunks:
            raise RuntimeError("No text chunks could be created from this PDF.")

        # 4) Generate CPU SentenceTransformer embeddings
        texts = [chunk["text"] for chunk in chunks]
        embeddings = generate_embeddings(texts)

        # 5) Persist vectors in user-isolated FAISS index on local disk
        vector_ids = add_user_embeddings(
            user_id=user_id,
            embeddings=embeddings,
            chunk_records=chunks,
        )

        # 6) Store chunk text & metadata (without binary vectors) in MongoDB
        now = _utc_now()
        chunk_docs = [
            {
                "user_id": chunk["user_id"],
                "paper_id": chunk["paper_id"],
                "chunk_id": chunk["chunk_id"],
                "chunk_index": chunk["chunk_index"],
                "page_number": chunk["page_number"],
                "text": chunk["text"],
                "char_count": chunk["char_count"],
                "vector_id": vector_ids[idx],
                "created_at": now,
            }
            for idx, chunk in enumerate(chunks)
        ]
        # Replace any partial chunks for idempotency
        db["paper_chunks"].delete_many({"user_id": user_id, "paper_id": paper_id})
        db["paper_chunks"].insert_many(chunk_docs)

        # 7) Mark completed ONLY after all steps succeeded
        db["papers"].update_one(
            {"_id": object_id, "user_id": user_id},
            {
                "$set": {
                    "status": "completed",
                    "page_count": page_count,
                    "pages": [
                        {"page_number": p["page_number"], "char_count": p["char_count"]}
                        for p in pages
                    ],
                    "chunk_count": len(chunk_docs),
                    "total_chars": total_chars,
                    "faiss_indexed": True,
                    "embedding_model": settings.embedding_model_name,
                    "error_message": None,
                    "processed_at": now,
                    "updated_at": now,
                }
            },
        )

        # Record real upload completion activity for Dashboard/History
        db["activity_history"].insert_one(
            {
                "user_id": user_id,
                "action": "paper_uploaded",
                "title": f"Uploaded and indexed {original_filename}",
                "metadata": {
                    "paper_id": paper_id,
                    "page_count": page_count,
                    "chunk_count": len(chunk_docs),
                },
                "created_at": now,
            }
        )
        logger.info(
            "Processed paper %s (%d pages, %d chunks) for user %s.",
            paper_id,
            page_count,
            len(chunk_docs),
            user_id,
        )

    except Exception as exc:
        logger.exception("Failed processing paper %s: %s", paper_id, exc)
        safe_message = (
            str(exc)
            if isinstance(exc, (RuntimeError, ValueError))
            else "PDF processing failed due to an unexpected server error."
        )
        db["papers"].update_one(
            {"_id": object_id, "user_id": user_id},
            {
                "$set": {
                    "status": "failed",
                    "faiss_indexed": False,
                    "error_message": safe_message[:400],
                    "updated_at": _utc_now(),
                }
            },
        )
