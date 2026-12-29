from pydantic import BaseModel, Field


class PaperPageInfo(BaseModel):
    page_number: int
    char_count: int


class PaperUploadItemResult(BaseModel):
    id: str | None = None
    file_name: str
    title: str | None = None
    file_size: int = 0
    status: str  # "processing" | "failed"
    error_message: str | None = None
    page_count: int = 0


class PaperUploadResponse(BaseModel):
    accepted_count: int
    rejected_count: int
    results: list[PaperUploadItemResult] = Field(default_factory=list)


class PaperStatusResponse(BaseModel):
    id: str
    file_name: str
    title: str
    file_size: int
    status: str  # "processing" | "completed" | "ocr_required" | "failed"
    page_count: int = 0
    chunk_count: int = 0
    faiss_indexed: bool = False
    error_message: str | None = None
    uploaded_at: str
    updated_at: str | None = None
    processed_at: str | None = None


class PaperDetailResponse(PaperStatusResponse):
    pages: list[PaperPageInfo] = Field(default_factory=list)
    embedding_model: str | None = None
