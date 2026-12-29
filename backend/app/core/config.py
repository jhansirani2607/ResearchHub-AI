import os
from dataclasses import dataclass
from pathlib import Path
from dotenv import load_dotenv

# Always resolve backend/.env relative to this file so running from any folder works
BACKEND_DIR = Path(__file__).resolve().parents[2]
ENV_PATH = BACKEND_DIR / ".env"

load_dotenv(dotenv_path=ENV_PATH)

PLACEHOLDER_JWT_SECRETS = {
    "",
    "replace-with-a-long-random-secret-key",
    "change-me",
    "secret",
}


PLACEHOLDER_GEMINI_KEYS = {
    "",
    "your-gemini-api-key-here",
    "replace-with-your-gemini-key",
}


@dataclass(frozen=True)
class Settings:
    app_name: str
    app_env: str
    debug: bool
    api_host: str
    api_port: int
    frontend_origins: list[str]
    mongodb_uri: str
    mongodb_db_name: str
    jwt_secret_key: str
    jwt_algorithm: str
    jwt_access_token_expire_minutes: int
    env_file_exists: bool
    storage_base_dir: Path
    upload_dir: Path
    faiss_index_dir: Path
    max_upload_size_mb: int
    embedding_model_name: str
    gemini_api_key: str
    gemini_model: str
    arxiv_api_base_url: str
    semantic_scholar_api_base_url: str
    semantic_scholar_api_key: str


def _resolve_backend_path(raw: str | None, default_relative: str) -> Path:
    value = (raw or default_relative).strip() or default_relative
    path = Path(value)
    if path.is_absolute():
        return path.resolve()
    return (BACKEND_DIR / path).resolve()


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _parse_origins(raw: str | None) -> list[str]:
    if not raw:
        return ["http://localhost:5173", "http://127.0.0.1:5173"]
    return [item.strip() for item in raw.split(",") if item.strip()]


def load_settings() -> Settings:
    return Settings(
        app_name=os.getenv("APP_NAME", "ResearchHub AI"),
        app_env=os.getenv("APP_ENV", "development"),
        debug=_parse_bool(os.getenv("DEBUG"), default=False),
        api_host=os.getenv("API_HOST", "127.0.0.1"),
        api_port=int(os.getenv("API_PORT", "8000")),
        frontend_origins=_parse_origins(os.getenv("FRONTEND_ORIGINS")),
        mongodb_uri=os.getenv("MONGODB_URI", "").strip(),
        mongodb_db_name=os.getenv("MONGODB_DB_NAME", "researchhub_ai").strip(),
        jwt_secret_key=os.getenv("JWT_SECRET_KEY", "").strip(),
        jwt_algorithm=os.getenv("JWT_ALGORITHM", "HS256").strip(),
        jwt_access_token_expire_minutes=int(
            os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "60")
        ),
        env_file_exists=ENV_PATH.exists(),
        storage_base_dir=_resolve_backend_path(os.getenv("STORAGE_BASE_DIR"), "data"),
        upload_dir=_resolve_backend_path(os.getenv("UPLOAD_DIR"), "data/uploads"),
        faiss_index_dir=_resolve_backend_path(
            os.getenv("FAISS_INDEX_DIR"), "data/vector_db"
        ),
        max_upload_size_mb=max(1, int(os.getenv("MAX_UPLOAD_SIZE_MB", "20"))),
        embedding_model_name=os.getenv(
            "EMBEDDING_MODEL_NAME", "sentence-transformers/all-MiniLM-L6-v2"
        ).strip(),
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip(),
        arxiv_api_base_url=os.getenv(
            "ARXIV_API_BASE_URL", "https://export.arxiv.org/api/query"
        ).strip(),
        semantic_scholar_api_base_url=os.getenv(
            "SEMANTIC_SCHOLAR_API_BASE_URL",
            "https://api.semanticscholar.org/graph/v1",
        ).strip().rstrip("/"),
        semantic_scholar_api_key=os.getenv("SEMANTIC_SCHOLAR_API_KEY", "").strip(),
    )


settings = load_settings()


def is_mongodb_uri_configured(current_settings: Settings = settings) -> bool:
    uri = current_settings.mongodb_uri
    return bool(uri) and "<username>" not in uri and "<cluster-url>" not in uri


def is_jwt_secret_configured(current_settings: Settings = settings) -> bool:
    secret = current_settings.jwt_secret_key
    return len(secret) >= 32 and secret not in PLACEHOLDER_JWT_SECRETS


def is_gemini_configured(current_settings: Settings = settings) -> bool:
    key = current_settings.gemini_api_key
    return bool(key) and key not in PLACEHOLDER_GEMINI_KEYS


def ensure_storage_dirs(current_settings: Settings = settings) -> None:
    """Ensures permanent PDF upload and FAISS vector DB directories exist."""
    current_settings.upload_dir.mkdir(parents=True, exist_ok=True)
    current_settings.faiss_index_dir.mkdir(parents=True, exist_ok=True)
