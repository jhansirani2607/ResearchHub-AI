import re
import uuid
from pathlib import Path
from typing import Any

PDF_MAGIC_HEADER = b"%PDF-"
MIN_EXTRACTABLE_CHARS = 30
DEFAULT_CHUNK_SIZE = 1000
DEFAULT_CHUNK_OVERLAP = 150

_UNSAFE_FILENAME_CHARS = re.compile(r"[^\w.\- ()]")
_USER_ID_PATTERN = re.compile(r"^[a-fA-F0-9]{24}$")


class PdfValidationError(ValueError):
    """Raised when an uploaded file fails format, size, or integrity validation."""


def validate_user_id_segment(user_id: str) -> str:
    """Ensures user_id is a safe MongoDB ObjectId hex string before path joins."""
    cleaned = (user_id or "").strip()
    if not _USER_ID_PATTERN.match(cleaned):
        raise ValueError("Invalid authenticated user identifier.")
    return cleaned


def sanitize_original_filename(filename: str | None) -> str:
    """Strips directory components and unsafe characters for display metadata."""
    raw = (filename or "").replace("\x00", "").strip()
    # Handle both Windows and POSIX separators regardless of host OS
    base = raw.replace("\\", "/").split("/")[-1].strip()
    if not base:
        return "document.pdf"
    cleaned = _UNSAFE_FILENAME_CHARS.sub("_", base).strip(" .")
    if not cleaned:
        return "document.pdf"
    if len(cleaned) > 180:
        stem = cleaned[:176].rstrip(" .")
        cleaned = f"{stem}.pdf"
    return cleaned


def derive_title_from_filename(file_name: str) -> str:
    """Builds a readable fallback paper title from the sanitized filename."""
    stem = Path(file_name).stem
    readable = re.sub(r"[_\-]+", " ", stem)
    readable = re.sub(r"\s+", " ", readable).strip()
    return readable[:160] if readable else "Untitled Paper"


def validate_pdf_bytes(
    data: bytes,
    original_filename: str | None,
    max_size_bytes: int,
) -> tuple[str, int]:
    """Validates extension, size, PDF header signature, and PyMuPDF integrity.

    Returns (sanitized_filename, page_count).
    """
    safe_name = sanitize_original_filename(original_filename)
    if not safe_name.lower().endswith(".pdf"):
        raise PdfValidationError("Only PDF files (.pdf) are supported.")

    if not data:
        raise PdfValidationError("The uploaded PDF file is empty.")

    if len(data) > max_size_bytes:
        max_mb = max_size_bytes // (1024 * 1024)
        raise PdfValidationError(
            f"File exceeds the maximum allowed size of {max_mb} MB."
        )

    if not data.startswith(PDF_MAGIC_HEADER):
        raise PdfValidationError(
            "Invalid file content. The file does not appear to be a valid PDF."
        )

    try:
        import fitz  # PyMuPDF
    except ImportError as exc:
        raise PdfValidationError(
            "PyMuPDF is not installed in backend/venv. Run: python -m pip install -r requirements.txt"
        ) from exc

    try:
        with fitz.open(stream=data, filetype="pdf") as doc:
            if doc.needs_pass:
                raise PdfValidationError(
                    "Password-protected PDFs are not supported yet."
                )
            page_count = doc.page_count
            if page_count <= 0:
                raise PdfValidationError("The PDF file contains no pages.")
    except PdfValidationError:
        raise
    except Exception as exc:
        raise PdfValidationError(
            "Corrupted or unreadable PDF file. Please verify the file and try again."
        ) from exc

    return safe_name, page_count


def save_user_pdf(
    data: bytes,
    user_id: str,
    upload_dir: Path,
) -> tuple[str, Path]:
    """Stores PDF bytes securely using a UUID filename inside upload_dir/<user_id>.

    Returns (relative_storage_path, absolute_file_path).
    """
    safe_user_id = validate_user_id_segment(user_id)
    base_dir = upload_dir.resolve()
    user_dir = (base_dir / safe_user_id).resolve()

    if base_dir not in user_dir.parents:
        raise ValueError("Resolved upload directory escaped configured storage root.")

    user_dir.mkdir(parents=True, exist_ok=True)
    stored_filename = f"{uuid.uuid4().hex}.pdf"
    target_path = (user_dir / stored_filename).resolve()

    if user_dir not in target_path.parents:
        raise ValueError("Resolved file path escaped user upload directory.")

    target_path.write_bytes(data)
    relative_path = f"{safe_user_id}/{stored_filename}"
    return relative_path, target_path


def clean_extracted_text(text: str) -> str:
    """Normalizes extracted PDF text while preserving paragraph breaks."""
    if not text:
        return ""
    normalized = text.replace("\x00", "").replace("\r\n", "\n").replace("\r", "\n")
    # Rejoin simple end-of-line word hyphenations (e.g., "trans-\nformer")
    normalized = re.sub(r"([A-Za-z])-\n([a-z])", r"\1\2", normalized)
    # Collapse repeated spaces/tabs on each line
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in normalized.split("\n")]
    joined = "\n".join(lines)
    # Collapse 3+ consecutive newlines down to a single paragraph separator
    joined = re.sub(r"\n{3,}", "\n\n", joined)
    return joined.strip()


def extract_pdf_pages(file_path: Path) -> tuple[list[dict[str, Any]], int, int]:
    """Extracts cleaned text page-by-page using PyMuPDF.

    Returns (pages, page_count, total_char_count).
    """
    try:
        import fitz  # PyMuPDF
    except ImportError as exc:
        raise RuntimeError(
            "PyMuPDF is not installed in backend/venv. Run: python -m pip install -r requirements.txt"
        ) from exc

    pages: list[dict[str, Any]] = []
    total_chars = 0

    with fitz.open(file_path) as doc:
        page_count = doc.page_count
        for index in range(page_count):
            page = doc.load_page(index)
            raw_text = page.get_text("text")
            cleaned = clean_extracted_text(raw_text)
            char_count = len(cleaned)
            total_chars += char_count
            pages.append(
                {
                    "page_number": index + 1,
                    "text": cleaned,
                    "char_count": char_count,
                }
            )

    return pages, page_count, total_chars


def is_scanned_pdf(page_count: int, total_chars: int) -> bool:
    """Detects PDFs with no meaningful extractable text (OCR required)."""
    return page_count > 0 and total_chars < MIN_EXTRACTABLE_CHARS


def _split_text_with_overlap(
    text: str,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    chunk_overlap: int = DEFAULT_CHUNK_OVERLAP,
) -> list[str]:
    if not text:
        return []
    if len(text) <= chunk_size:
        return [text]

    chunks: list[str] = []
    start = 0
    text_length = len(text)

    while start < text_length:
        end = min(start + chunk_size, text_length)
        if end < text_length:
            # Prefer breaking on a paragraph or whitespace boundary near the end
            break_pos = text.rfind("\n\n", start + chunk_size // 2, end)
            if break_pos == -1:
                break_pos = text.rfind(" ", start + chunk_size // 2, end)
            if break_pos != -1:
                end = break_pos

        snippet = text[start:end].strip()
        if snippet:
            chunks.append(snippet)

        if end >= text_length:
            break

        next_start = max(end - chunk_overlap, start + 1)
        start = next_start

    return chunks


def chunk_pages(
    pages: list[dict[str, Any]],
    user_id: str,
    paper_id: str,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    chunk_overlap: int = DEFAULT_CHUNK_OVERLAP,
) -> list[dict[str, Any]]:
    """Splits page-wise text into overlapping chunks while preserving page numbers."""
    all_chunks: list[dict[str, Any]] = []
    chunk_index = 0

    for page in pages:
        page_number = int(page["page_number"])
        page_text = (page.get("text") or "").strip()
        if not page_text:
            continue

        page_chunks = _split_text_with_overlap(
            page_text, chunk_size=chunk_size, chunk_overlap=chunk_overlap
        )
        for local_idx, chunk_text in enumerate(page_chunks):
            chunk_id = f"{paper_id}_p{page_number}_c{local_idx}"
            all_chunks.append(
                {
                    "user_id": user_id,
                    "paper_id": paper_id,
                    "chunk_id": chunk_id,
                    "chunk_index": chunk_index,
                    "page_number": page_number,
                    "text": chunk_text,
                    "char_count": len(chunk_text),
                }
            )
            chunk_index += 1

    return all_chunks
