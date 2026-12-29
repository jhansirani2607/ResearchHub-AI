import logging
import threading
from typing import Any

from app.core.config import settings

logger = logging.getLogger(__name__)

_model_lock = threading.Lock()
_embedding_model: Any | None = None


def _get_embedding_model() -> Any:
    """Lazy-loads the CPU SentenceTransformer model once per server process."""
    global _embedding_model
    if _embedding_model is not None:
        return _embedding_model

    with _model_lock:
        if _embedding_model is not None:
            return _embedding_model

        try:
            from sentence_transformers import SentenceTransformer
        except ImportError as exc:
            raise RuntimeError(
                "sentence-transformers is not installed in backend/venv. "
                "Install CPU PyTorch and sentence-transformers before uploading PDFs."
            ) from exc

        logger.info(
            "Loading SentenceTransformer model '%s' on CPU...",
            settings.embedding_model_name,
        )
        _embedding_model = SentenceTransformer(
            settings.embedding_model_name,
            device="cpu",
        )
        return _embedding_model


def generate_embeddings(texts: list[str]) -> Any:
    """Generates L2-normalized float32 embeddings suitable for cosine FAISS search."""
    try:
        import numpy as np
    except ImportError as exc:
        raise RuntimeError(
            "numpy is not installed in backend/venv. "
            "Run: python -m pip install -r requirements.txt"
        ) from exc

    if not texts:
        return np.empty((0, 0), dtype=np.float32)

    model = _get_embedding_model()
    vectors = model.encode(
        texts,
        convert_to_numpy=True,
        normalize_embeddings=True,
        show_progress_bar=False,
    )
    return np.asarray(vectors, dtype=np.float32)
