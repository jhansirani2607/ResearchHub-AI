import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pymongo.errors import PyMongoError

from app.core.config import (
    ensure_storage_dirs,
    is_gemini_configured,
    is_jwt_secret_configured,
    settings,
)
from app.db.indexes import ensure_indexes
from app.db.mongo import (
    check_mongo_health,
    close_mongo_connection,
    connect_to_mongo,
    get_database,
)
from app.routers import (
    analysis,
    auth,
    chat,
    compare,
    contradictions,
    dashboard,
    discover,
    history,
    knowledge_graph,
    methodology,
    papers,
    proposals,
    research_gaps,
    research_ideas,
    saved_research,
    settings as settings_router,
    trends,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_storage_dirs(settings)
    connected = connect_to_mongo()
    if connected:
        try:
            ensure_indexes(get_database())
        except PyMongoError as exc:
            logger.error("Failed to ensure MongoDB indexes: %s", exc)
    yield
    close_mongo_connection()


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="AI-Powered Research Assistant for Paper Analysis and Research Idea Discovery",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.frontend_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(PyMongoError)
async def handle_pymongo_error(_request, exc: PyMongoError) -> JSONResponse:
    logger.error("Unhandled MongoDB error: %s", exc)
    return JSONResponse(
        status_code=503,
        content={"detail": "Database operation failed. Please try again later."},
    )


@app.get("/", tags=["Health"])
def read_root() -> dict:
    return {
        "name": settings.app_name,
        "version": "1.0.0",
        "modules": 17,
        "docs": "/docs",
        "health": "/api/health",
    }


@app.get("/api/health", tags=["Health"])
def health_check() -> dict:
    db_status = check_mongo_health()
    return {
        "status": "ok",
        "env_file_exists": settings.env_file_exists,
        "jwt_configured": is_jwt_secret_configured(),
        "gemini_configured": is_gemini_configured(),
        "storage_ready": settings.upload_dir.exists() and settings.faiss_index_dir.exists(),
        "database": "connected" if db_status["connected"] else "disconnected",
        "database_name": db_status["database"],
        "detail": db_status["detail"],
    }


# Register all 17 module routers
app.include_router(auth.router)
app.include_router(dashboard.router)
app.include_router(discover.router)
app.include_router(papers.router)
app.include_router(analysis.router)
app.include_router(chat.router)
app.include_router(compare.router)
app.include_router(research_gaps.router)
app.include_router(contradictions.router)
app.include_router(research_ideas.router)
app.include_router(methodology.router)
app.include_router(trends.router)
app.include_router(knowledge_graph.router)
app.include_router(proposals.router)
app.include_router(saved_research.router)
app.include_router(history.router)
app.include_router(settings_router.router)
