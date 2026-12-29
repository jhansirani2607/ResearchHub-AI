import json
import os
import threading
from pathlib import Path
from typing import Any

from app.core.config import settings
from app.services.pdf_service import validate_user_id_segment

_faiss_lock = threading.Lock()


def _get_faiss():
    try:
        import faiss
    except ImportError as exc:
        raise RuntimeError(
            "faiss-cpu is not installed in backend/venv. "
            "Install requirements.txt before processing PDFs."
        ) from exc
    return faiss


def _user_index_paths(user_id: str, base_dir: Path | None = None) -> tuple[Path, Path]:
    safe_user_id = validate_user_id_segment(user_id)
    root = (base_dir or settings.faiss_index_dir).resolve()
    user_dir = (root / safe_user_id).resolve()

    if root not in user_dir.parents:
        raise ValueError("Resolved FAISS directory escaped configured storage root.")

    user_dir.mkdir(parents=True, exist_ok=True)
    return user_dir / "index.faiss", user_dir / "metadata.json"


def _get_numpy():
    try:
        import numpy as np
    except ImportError as exc:
        raise RuntimeError(
            "numpy is not installed in backend/venv. "
            "Run: python -m pip install -r requirements.txt"
        ) from exc
    return np


def add_user_embeddings(
    user_id: str,
    embeddings: Any,
    chunk_records: list[dict[str, Any]],
    base_dir: Path | None = None,
) -> list[int]:
    """Appends embeddings and chunk mapping atomically to the user's FAISS index.

    Returns the list of assigned FAISS vector IDs matching `chunk_records` order.
    """
    np = _get_numpy()
    if len(chunk_records) == 0 or embeddings.size == 0:
        return []

    vectors = np.asarray(embeddings, dtype=np.float32)
    if vectors.ndim != 2 or vectors.shape[0] != len(chunk_records):
        raise ValueError("Embedding array shape does not match chunk metadata count.")

    dimension = int(vectors.shape[1])
    faiss = _get_faiss()

    with _faiss_lock:
        index_path, meta_path = _user_index_paths(user_id, base_dir=base_dir)

        if index_path.exists() and meta_path.exists():
            index = faiss.read_index(str(index_path))
            if index.d != dimension:
                raise RuntimeError(
                    f"Existing FAISS index dimension ({index.d}) does not match "
                    f"embedding model dimension ({dimension})."
                )
            with meta_path.open("r", encoding="utf-8") as handle:
                metadata: list[dict[str, Any]] = json.load(handle)
        else:
            # Inner product on L2-normalized vectors equals cosine similarity
            index = faiss.IndexFlatIP(dimension)
            metadata = []

        start_vector_id = int(index.ntotal)
        index.add(vectors)

        assigned_ids: list[int] = []
        for offset, chunk in enumerate(chunk_records):
            vector_id = start_vector_id + offset
            assigned_ids.append(vector_id)
            metadata.append(
                {
                    "vector_id": vector_id,
                    "user_id": chunk["user_id"],
                    "paper_id": chunk["paper_id"],
                    "chunk_id": chunk["chunk_id"],
                    "page_number": chunk["page_number"],
                }
            )

        # Atomic writes avoid corrupting the persistent index if interrupted
        tmp_index = index_path.with_suffix(".faiss.tmp")
        tmp_meta = meta_path.with_suffix(".json.tmp")

        faiss.write_index(index, str(tmp_index))
        with tmp_meta.open("w", encoding="utf-8") as handle:
            json.dump(metadata, handle)

        os.replace(tmp_index, index_path)
        os.replace(tmp_meta, meta_path)

        return assigned_ids


def get_user_index_stats(user_id: str, base_dir: Path | None = None) -> dict[str, Any]:
    """Returns basic metadata about the user's persisted FAISS index."""
    index_path, meta_path = _user_index_paths(user_id, base_dir=base_dir)
    if not index_path.exists() or not meta_path.exists():
        return {"exists": False, "vector_count": 0}
    faiss = _get_faiss()
    np = _get_numpy()
    index = faiss.read_index(str(index_path))
    return {"exists": True, "vector_count": int(index.ntotal), "dimension": int(index.d)}


def search_user_embeddings(
    user_id: str,
    query_embedding: Any,
    paper_ids: list[str] | None = None,
    top_k: int = 6,
    min_score: float = 0.0,
    base_dir: Path | None = None,
) -> list[dict[str, Any]]:
    """Searches ONLY the authenticated user's persisted FAISS index.

    Optionally restricts results to the specified `paper_ids`.
    """
    np = _get_numpy()
    index_path, meta_path = _user_index_paths(user_id, base_dir=base_dir)
    if not index_path.exists() or not meta_path.exists():
        return []

    query = np.asarray(query_embedding, dtype=np.float32)
    if query.ndim == 1:
        query = query.reshape(1, -1)

    faiss = _get_faiss()
    allowed_set = set(paper_ids) if paper_ids else None

    with _faiss_lock:
        index = faiss.read_index(str(index_path))
        if index.ntotal == 0 or query.shape[1] != index.d:
            return []

        with meta_path.open("r", encoding="utf-8") as handle:
            metadata: list[dict[str, Any]] = json.load(handle)

        # Fetch enough candidates to filter cleanly by selected paper_ids
        search_k = int(index.ntotal) if allowed_set else min(top_k * 3, int(index.ntotal))
        scores, indices = index.search(query, search_k)

    hits: list[dict[str, Any]] = []
    for score, idx in zip(scores[0], indices[0]):
        if idx < 0 or idx >= len(metadata):
            continue
        meta = metadata[idx]
        if meta.get("user_id") != user_id:
            continue
        if allowed_set is not None and meta.get("paper_id") not in allowed_set:
            continue
        if float(score) < min_score:
            continue
        hits.append(
            {
                **meta,
                "score": round(float(score), 4),
            }
        )
        if len(hits) >= top_k:
            break

    return hits


def remove_paper_embeddings(
    user_id: str,
    paper_id: str,
    base_dir: Path | None = None,
) -> int:
    """Removes all vectors belonging to `paper_id` from the user's FAISS index.

    Rebuilds the compact index atomically. Returns the number of removed vectors.
    """
    faiss = _get_faiss()
    np = _get_numpy()

    with _faiss_lock:
        index_path, meta_path = _user_index_paths(user_id, base_dir=base_dir)
        if not index_path.exists() or not meta_path.exists():
            return 0

        index = faiss.read_index(str(index_path))
        with meta_path.open("r", encoding="utf-8") as handle:
            metadata: list[dict[str, Any]] = json.load(handle)

        keep_indices: list[int] = []
        new_metadata: list[dict[str, Any]] = []
        removed = 0

        for pos, item in enumerate(metadata):
            if item.get("paper_id") == paper_id and item.get("user_id") == user_id:
                removed += 1
                continue
            keep_indices.append(pos)
            new_metadata.append({**item, "vector_id": len(new_metadata)})

        if removed == 0:
            return 0

        if not keep_indices:
            index_path.unlink(missing_ok=True)
            meta_path.unlink(missing_ok=True)
            return removed

        vectors = np.vstack([index.reconstruct(pos) for pos in keep_indices]).astype(
            np.float32
        )
        new_index = faiss.IndexFlatIP(int(index.d))
        new_index.add(vectors)

        tmp_index = index_path.with_suffix(".faiss.tmp")
        tmp_meta = meta_path.with_suffix(".json.tmp")
        faiss.write_index(new_index, str(tmp_index))
        with tmp_meta.open("w", encoding="utf-8") as handle:
            json.dump(new_metadata, handle)
        os.replace(tmp_index, index_path)
        os.replace(tmp_meta, meta_path)

        return removed
