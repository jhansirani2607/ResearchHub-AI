from pathlib import Path
from datetime import datetime, timezone
from typing import Any

from bson import ObjectId
from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse

from app.ai.vector_store import remove_paper_embeddings
from app.core.config import settings
from app.core.security import get_current_user
from app.db.mongo import get_database
from app.schemas.papers import (
    PaperDetailResponse,
    PaperPageInfo,
    PaperStatusResponse,
    PaperUploadItemResult,
    PaperUploadResponse,
)
from app.services.pdf_service import (
    PdfValidationError,
    derive_title_from_filename,
    sanitize_original_filename,
    save_user_pdf,
    validate_pdf_bytes,
    validate_user_id_segment,
)
from app.services.upload_pipeline import process_uploaded_paper

router = APIRouter(prefix="/api/papers", tags=["Upload Papers"])

MAX_FILES_PER_REQUEST = 10


def _format_ts(value: Any) -> str:
    if isinstance(value, datetime):
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    return ""


def _serialize_paper_status(doc: dict[str, Any]) -> PaperStatusResponse:
    return PaperStatusResponse(
        id=str(doc["_id"]),
        file_name=doc.get("file_name") or "document.pdf",
        title=doc.get("title") or "Untitled Paper",
        file_size=int(doc.get("file_size") or 0),
        status=doc.get("status") or "processing",
        page_count=int(doc.get("page_count") or 0),
        chunk_count=int(doc.get("chunk_count") or 0),
        faiss_indexed=bool(doc.get("faiss_indexed", False)),
        error_message=doc.get("error_message"),
        uploaded_at=_format_ts(doc.get("uploaded_at")),
        updated_at=_format_ts(doc.get("updated_at")) or None,
        processed_at=_format_ts(doc.get("processed_at")) or None,
    )


@router.post(
    "/upload",
    response_model=PaperUploadResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def upload_papers(
    background_tasks: BackgroundTasks,
    files: list[UploadFile] = File(...),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> PaperUploadResponse:
    """Validates and saves 1 or more PDFs securely, then processes them asynchronously."""
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please select at least one PDF file to upload.",
        )

    if len(files) > MAX_FILES_PER_REQUEST:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"You can upload at most {MAX_FILES_PER_REQUEST} PDF files at a time.",
        )

    db = get_database()
    # Never trust any client-supplied user ID; always use the verified JWT user.
    user_id = str(current_user["_id"])
    max_size_bytes = settings.max_upload_size_mb * 1024 * 1024

    results: list[PaperUploadItemResult] = []
    accepted_count = 0
    rejected_count = 0

    for upload in files:
        raw_filename = upload.filename or "document.pdf"
        safe_display_name = sanitize_original_filename(raw_filename)

        try:
            # Read slightly above max limit to reject oversized files safely
            data = await upload.read(max_size_bytes + 1)
            safe_name, page_count = validate_pdf_bytes(
                data=data,
                original_filename=raw_filename,
                max_size_bytes=max_size_bytes,
            )

            relative_path, abs_path = save_user_pdf(
                data=data,
                user_id=user_id,
                upload_dir=settings.upload_dir,
            )

            now = datetime.now(timezone.utc)
            title = derive_title_from_filename(safe_name)

            paper_doc = {
                "user_id": user_id,
                "title": title,
                "file_name": safe_name,
                "storage_path": relative_path,
                "file_size": len(data),
                "content_type": "application/pdf",
                "source_type": "uploaded",
                "status": "processing",
                "page_count": page_count,
                "pages": [],
                "chunk_count": 0,
                "total_chars": 0,
                "faiss_indexed": False,
                "embedding_model": None,
                "error_message": None,
                "uploaded_at": now,
                "updated_at": now,
                "processed_at": None,
            }
            inserted = db["papers"].insert_one(paper_doc)
            paper_id = str(inserted.inserted_id)

            background_tasks.add_task(
                process_uploaded_paper,
                paper_id=paper_id,
                user_id=user_id,
                file_path=abs_path,
                original_filename=safe_name,
            )

            accepted_count += 1
            results.append(
                PaperUploadItemResult(
                    id=paper_id,
                    file_name=safe_name,
                    title=title,
                    file_size=len(data),
                    status="processing",
                    page_count=page_count,
                )
            )
        except PdfValidationError as exc:
            rejected_count += 1
            results.append(
                PaperUploadItemResult(
                    file_name=safe_display_name,
                    file_size=0,
                    status="failed",
                    error_message=str(exc),
                )
            )
        except Exception:
            rejected_count += 1
            results.append(
                PaperUploadItemResult(
                    file_name=safe_display_name,
                    file_size=0,
                    status="failed",
                    error_message="Failed to store the uploaded file. Please try again.",
                )
            )
        finally:
            await upload.close()

    # If every single file in the request failed validation, return HTTP 400 cleanly.
    if accepted_count == 0 and rejected_count > 0:
        first_error = results[0].error_message or "No valid PDF files were uploaded."
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=first_error,
        )

    return PaperUploadResponse(
        accepted_count=accepted_count,
        rejected_count=rejected_count,
        results=results,
    )


@router.get("/uploads", response_model=list[PaperStatusResponse])
def list_user_uploads(
    limit: int = Query(default=20, ge=1, le=50),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[PaperStatusResponse]:
    """Lists recent uploaded PDFs owned strictly by the authenticated user."""
    db = get_database()
    user_id = str(current_user["_id"])

    docs = list(
        db["papers"]
        .find(
            {"user_id": user_id, "source_type": {"$ne": "discovered"}},
            {"storage_path": 0, "pages": 0},
        )
        .sort("uploaded_at", -1)
        .limit(limit)
    )
    return [_serialize_paper_status(doc) for doc in docs]


@router.get("/library")
def list_library_papers(
    q: str | None = Query(default=None, max_length=200),
    status_filter: str | None = Query(default=None, alias="status"),
    source_type: str | None = Query(default=None),
    sort: str = Query(default="newest"),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[dict[str, Any]]:
    """Lists all uploaded and discovered papers owned by the authenticated user."""
    db = get_database()
    user_id = str(current_user["_id"])
    query: dict[str, Any] = {"user_id": user_id}

    if status_filter and status_filter != "all":
        query["status"] = status_filter
    if source_type and source_type != "all":
        query["source_type"] = source_type

    sort_dir = 1 if sort == "oldest" else -1
    docs = list(
        db["papers"]
        .find(query, {"storage_path": 0, "pages": 0})
        .sort("uploaded_at", sort_dir)
        .limit(200)
    )

    if q and q.strip():
        needle = q.strip().lower()
        docs = [
            d
            for d in docs
            if needle in (d.get("title") or "").lower()
            or needle in (d.get("file_name") or "").lower()
            or needle in (d.get("abstract") or "").lower()
            or any(needle in a.lower() for a in (d.get("authors") or []))
        ]

    # Attach actual analysis counts from `paper_analyses`
    analyzed_ids = set(
        db["paper_analyses"].distinct("paper_id", {"user_id": user_id})
    )

    items: list[dict[str, Any]] = []
    for doc in docs:
        pid = str(doc["_id"])
        items.append(
            {
                "id": pid,
                "title": doc.get("title") or "Untitled Paper",
                "file_name": doc.get("file_name") or "—",
                "file_size": int(doc.get("file_size") or 0),
                "source_type": doc.get("source_type") or "uploaded",
                "source": doc.get("source") or "Upload",
                "authors": doc.get("authors") or [],
                "abstract": doc.get("abstract") or "",
                "year": doc.get("year"),
                "venue": doc.get("venue") or "",
                "url": doc.get("url"),
                "pdf_url": doc.get("pdf_url"),
                "status": doc.get("status") or "processing",
                "page_count": int(doc.get("page_count") or 0),
                "chunk_count": int(doc.get("chunk_count") or 0),
                "faiss_indexed": bool(doc.get("faiss_indexed", False)),
                "has_analysis": pid in analyzed_ids,
                "error_message": doc.get("error_message"),
                "uploaded_at": _format_ts(doc.get("uploaded_at")),
            }
        )
    return items


@router.get("/{paper_id}/file")
def view_paper_pdf(
    paper_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
):
    """Serves an uploaded PDF strictly to its authenticated owner."""
    if not ObjectId.is_valid(paper_id):
        raise HTTPException(status_code=404, detail="Paper not found.")

    db = get_database()
    user_id = validate_user_id_segment(str(current_user["_id"]))
    doc = db["papers"].find_one({"_id": ObjectId(paper_id), "user_id": user_id})
    if not doc or not doc.get("storage_path"):
        raise HTTPException(status_code=404, detail="PDF file not available for this paper.")

    base_dir = settings.upload_dir.resolve()
    target_path = (base_dir / doc["storage_path"]).resolve()
    if base_dir not in target_path.parents or not target_path.exists():
        raise HTTPException(status_code=404, detail="Stored PDF file not found on disk.")

    return FileResponse(
        path=str(target_path),
        media_type="application/pdf",
        filename=doc.get("file_name") or "paper.pdf",
    )


@router.post("/{paper_id}/reprocess", status_code=status.HTTP_202_ACCEPTED)
def reprocess_paper(
    paper_id: str,
    background_tasks: BackgroundTasks,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> PaperStatusResponse:
    """Re-runs extraction, chunking, embeddings, and FAISS indexing for an uploaded PDF."""
    if not ObjectId.is_valid(paper_id):
        raise HTTPException(status_code=404, detail="Paper not found.")

    db = get_database()
    user_id = validate_user_id_segment(str(current_user["_id"]))
    doc = db["papers"].find_one({"_id": ObjectId(paper_id), "user_id": user_id})
    if not doc or not doc.get("storage_path"):
        raise HTTPException(
            status_code=400,
            detail="Only uploaded PDF papers can be re-processed.",
        )

    base_dir = settings.upload_dir.resolve()
    abs_path = (base_dir / doc["storage_path"]).resolve()
    if base_dir not in abs_path.parents or not abs_path.exists():
        raise HTTPException(status_code=404, detail="Stored PDF file not found.")

    # Clean old vectors/chunks before re-indexing
    remove_paper_embeddings(user_id=user_id, paper_id=paper_id)
    db["paper_chunks"].delete_many({"user_id": user_id, "paper_id": paper_id})

    now = datetime.now(timezone.utc)
    db["papers"].update_one(
        {"_id": ObjectId(paper_id), "user_id": user_id},
        {
            "$set": {
                "status": "processing",
                "error_message": None,
                "faiss_indexed": False,
                "updated_at": now,
            }
        },
    )
    doc["status"] = "processing"
    doc["updated_at"] = now

    background_tasks.add_task(
        process_uploaded_paper,
        paper_id=paper_id,
        user_id=user_id,
        file_path=abs_path,
        original_filename=doc.get("file_name") or "paper.pdf",
    )
    return _serialize_paper_status(doc)


@router.delete("/{paper_id}")
def delete_paper(
    paper_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Deletes a paper and cleans up its stored PDF, chunks, and FAISS vectors."""
    if not ObjectId.is_valid(paper_id):
        raise HTTPException(status_code=404, detail="Paper not found.")

    db = get_database()
    user_id = validate_user_id_segment(str(current_user["_id"]))
    doc = db["papers"].find_one({"_id": ObjectId(paper_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Paper not found.")

    # Clean local PDF safely if present
    storage_rel = doc.get("storage_path")
    if storage_rel:
        base_dir = settings.upload_dir.resolve()
        target_path = (base_dir / storage_rel).resolve()
        if base_dir in target_path.parents and target_path.exists():
            target_path.unlink(missing_ok=True)

    # Clean persisted FAISS vectors and MongoDB chunks
    removed_vectors = remove_paper_embeddings(user_id=user_id, paper_id=paper_id)
    db["paper_chunks"].delete_many({"user_id": user_id, "paper_id": paper_id})
    db["paper_analyses"].delete_many({"user_id": user_id, "paper_id": paper_id})
    db["papers"].delete_one({"_id": ObjectId(paper_id), "user_id": user_id})

    return {
        "message": "Paper deleted successfully.",
        "removed_vectors": removed_vectors,
    }


@router.get("/{paper_id}/status", response_model=PaperStatusResponse)
def get_paper_status(
    paper_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> PaperStatusResponse:
    """Returns real processing status for a paper owned by the authenticated user."""
    if not ObjectId.is_valid(paper_id):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Paper not found.",
        )

    db = get_database()
    user_id = str(current_user["_id"])
    doc = db["papers"].find_one(
        {"_id": ObjectId(paper_id), "user_id": user_id},
        {"storage_path": 0, "pages": 0},
    )
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Paper not found.",
        )
    return _serialize_paper_status(doc)


@router.get("/{paper_id}", response_model=PaperDetailResponse)
def get_paper_detail(
    paper_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> PaperDetailResponse:
    """Returns metadata and extracted page summary for a paper owned by the user."""
    if not ObjectId.is_valid(paper_id):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Paper not found.",
        )

    db = get_database()
    user_id = str(current_user["_id"])
    doc = db["papers"].find_one(
        {"_id": ObjectId(paper_id), "user_id": user_id},
        {"storage_path": 0},
    )
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Paper not found.",
        )

    base = _serialize_paper_status(doc)
    pages = [
        PaperPageInfo(
            page_number=int(p["page_number"]),
            char_count=int(p.get("char_count", 0)),
        )
        for p in doc.get("pages", [])
        if "page_number" in p
    ]
    return PaperDetailResponse(
        **base.model_dump(),
        pages=pages,
        embedding_model=doc.get("embedding_model"),
    )
