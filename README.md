# ResearchHub AI

**AI-Powered Research Assistant for Paper Analysis and Research Idea Discovery**

ResearchHub AI is a full-stack academic SaaS platform built as a final-year B.Tech CSE project. It enables students and researchers to discover, upload, index, analyze, compare, and explore scientific papers using Retrieval-Augmented Generation (RAG), persistent vector search, and evidence-first AI workflows.

> **Core Principle:** Verified evidence (source paper names, page numbers, real metadata) is always separated from AI-generated suggestions. Zero mock data or fabricated citations are used in production code.

---

## 1. Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite 6, JavaScript (ESM), Tailwind CSS 3, React Router 6, Axios, Recharts, Lucide React |
| **Backend** | Python 3.12.10, FastAPI, Uvicorn, PyMongo (`4.20.3`), dnspython (`2.9.2`), Pydantic v2, python-dotenv (`1.2.5`) |
| **Auth & Security** | `bcrypt` (direct salted hashing), `PyJWT` (HS256 Bearer tokens), CORS allowlist |
| **Document & Vector DB** | PyMuPDF (`fitz`), NumPy, `faiss-cpu` (`IndexFlatIP` cosine similarity) |
| **AI & NLP** | CPU-only PyTorch (`torch+cpu`), Sentence Transformers (`all-MiniLM-L6-v2`), Hugging Face Transformers, Google GenAI SDK (`google-genai`, model `gemini-3.5-flash-lite`), LangChain (`langchain`, `langchain-core`) |
| **Export & External APIs** | ReportLab (PDF), python-docx (DOCX), arXiv Atom API, Semantic Scholar Graph API v1 |
| **Database & Storage** | MongoDB Atlas (`researchhub_ai`) + Persistent local disk (`backend/data/uploads/`, `backend/data/vector_db/`) |
| **Testing & VCS** | pytest, FastAPI `TestClient`, httpx, Git / GitHub |

---

## 2. System Architecture & Workflow

### High-Level Architecture

```mermaid
flowchart LR
    U["User Browser (React + Vite :5173)"] -->|"Axios + JWT Bearer"| API["FastAPI Server (Uvicorn :8001)"]
    API --> AUTH["JWT Auth & User Isolation"]
    AUTH --> R["17 Modular API Routers"]
    R --> DB[("MongoDB Atlas (researchhub_ai)")]
    R --> FS[("Persistent Disk (data/uploads & data/vector_db)")]
    R --> AI["AI Layer (SentenceTransformers CPU, FAISS, google-genai)"]
    R --> EXT["External APIs (arXiv & Semantic Scholar)"]
```

### PDF Ingestion & RAG Pipeline

```mermaid
flowchart TD
    A["Multi-PDF Upload (Drag & Drop / Browse)"] --> B["Validate: JWT, .pdf ext, size, %PDF- header, PyMuPDF"]
    B --> C["Save UUID PDF in backend/data/uploads/{user_id}/"]
    C --> D["PyMuPDF Page-by-Page Extract & Clean"]
    D -->|"Total chars < 30"| E["Status: ocr_required (honest notice)"]
    D -->|"Text found"| F["Overlapping Chunking (preserves page_number)"]
    F --> G["CPU SentenceTransformers Embeddings (L2-normalized)"]
    G --> H["Atomic Per-User FAISS Write (data/vector_db/{user_id}/)"]
    H --> I["Save Chunks in MongoDB paper_chunks (no binary vectors)"]
    I --> J["Status: completed + Log activity_history"]
    J --> K["Ask AI: Embed Query -> FAISS Top-K -> MongoDB Chunks -> Gemini Cited Answer"]
```

---

## 3. Project Folder Structure

```text
D:\ResearchHub-AI\
├── .gitignore                        # Ignores .env, venv/, node_modules/, dist/, data/, storage/
├── README.md                         # Project documentation
├── backend\
│   ├── .env                          # Private secrets (NEVER committed)
│   ├── .env.example                  # Configuration template
│   ├── requirements.txt              # Python 3.12 dependencies
│   ├── venv\                         # Existing Python 3.12.10 virtual environment
│   ├── data\                         # Gitignored persistent production storage
│   │   ├── uploads\<user_id>\        # UUID-named uploaded PDFs
│   │   └── vector_db\<user_id>\      # index.faiss + metadata.json
│   ├── app\
│   │   ├── main.py                   # FastAPI entry point, lifespan, CORS, router wiring
│   │   ├── core\
│   │   │   ├── config.py             # Loads backend\.env, resolves paths, readiness helpers
│   │   │   └── security.py           # bcrypt hashing, JWT create/verify, get_current_user
│   │   ├── db\
│   │   │   ├── mongo.py              # PyMongo client, ping health check, HTTP 503 guard
│   │   │   └── indexes.py            # Unique & compound indexes across collections
│   │   ├── ai\
│   │   │   ├── embeddings.py         # Lazy-loaded CPU SentenceTransformer encoder
│   │   │   ├── vector_store.py       # Thread-safe atomic FAISS add/search/remove
│   │   │   └── gemini_client.py      # google-genai wrapper, JSON parser, 503 retry
│   │   ├── services\
│   │   │   ├── pdf_service.py        # Sanitize, validate, UUID save, extract, chunk
│   │   │   └── upload_pipeline.py    # Background PDF -> FAISS -> MongoDB orchestrator
│   │   ├── utils\
│   │   │   └── activity.py           # Shared activity logging, UTC format, chunk context
│   │   ├── schemas\
│   │   │   ├── auth.py               # Register/Login/UserPublic Pydantic models
│   │   │   ├── dashboard.py          # Stats, activity chart, recent items schemas
│   │   │   └── papers.py             # Upload, status, and paper detail schemas
│   │   └── routers\                  # 17 domain routers
│   │       ├── auth.py               # /api/auth
│   │       ├── dashboard.py          # /api/dashboard
│   │       ├── discover.py           # /api/discover
│   │       ├── papers.py             # /api/papers (Upload + My Library)
│   │       ├── analysis.py           # /api/analysis
│   │       ├── chat.py               # /api/chat (RAG Ask AI)
│   │       ├── compare.py            # /api/compare
│   │       ├── research_gaps.py      # /api/research-gaps
│   │       ├── contradictions.py     # /api/contradictions
│   │       ├── research_ideas.py     # /api/research-ideas
│   │       ├── methodology.py        # /api/methodology
│   │       ├── trends.py             # /api/trends
│   │       ├── knowledge_graph.py    # /api/knowledge-graph
│   │       ├── proposals.py          # /api/proposals (PDF/DOCX export)
│   │       ├── saved_research.py     # /api/saved-research
│   │       ├── history.py            # /api/history
│   │       └── settings.py           # /api/settings
│   └── tests\
│       ├── test_phase3.py            # Health, auth 401 guards, bcrypt hashing (5 tests)
│       ├── test_dashboard.py         # Zero counts, analysis rule, user isolation (3 tests)
│       ├── test_upload_papers.py     # Validation, pages, OCR flag, FAISS isolation (8 tests)
│       ├── test_all_modules.py       # All 17 auth guards, arXiv parser, trends (4 tests)
│       └── test_integration_real.py  # Opt-in live Atlas/PDF/FAISS/Gemini suite (3 tests)
└── frontend\
    ├── .env.example                  # Optional VITE_API_BASE_URL override
    ├── index.html
    ├── package.json
    ├── postcss.config.js
    ├── tailwind.config.js
    ├── vite.config.js
    └── src\
        ├── main.jsx
        ├── App.jsx                   # Public auth routes + protected 17-module shell
        ├── index.css                 # Tailwind base & neutral input focus overrides
        ├── config\modules.js         # Single source of truth for 5 sections & 17 routes
        ├── context\
        │   ├── AuthContext.jsx       # JWT session check, login/register/logout
        │   └── LayoutContext.jsx     # Collapsible sidebar + mobile drawer state
        ├── routes\                   # (ProtectedRoute lives in components/auth/)
        ├── services\
        │   ├── api.js                # Axios client (127.0.0.1:8001) + JWT interceptor
        │   ├── authService.js
        │   ├── dashboardService.js
        │   ├── paperService.js
        │   └── researchService.js
        ├── utils\validation.js       # Shared email, name, and password validators
        ├── components\
        │   ├── auth\                 # AuthLayout, ProtectedRoute
        │   ├── layout\               # AppShell, Sidebar (5 sections), Topbar (Ctrl+K)
        │   ├── charts\ActivityChart.jsx
        │   ├── modules\ModuleOverview.jsx
        │   └── ui\                   # Badge, Button, Card, StatCard, States, Modal, Table, Inputs
        └── pages\
            ├── auth\                 # LoginPage, RegisterPage
            ├── DashboardPage.jsx
            ├── NotFoundPage.jsx
            └── modules\              # 16 dedicated module pages
```

---

## 4. Installation & Run Guide (Windows PowerShell)

### Prerequisites
- Windows 10/11
- **Python 3.12.10** (existing `D:\ResearchHub-AI\backend\venv`)
- **Node.js** & **npm** (verified: `v26.15.1` / `11.21.3`)
- **MongoDB Atlas** cluster & **Google AI Studio Gemini API key**

### Step 1 — Backend Setup (`D:\ResearchHub-AI\backend`)
```powershell
cd D:\ResearchHub-AI\backend
.\venv\Scripts\Activate.ps1

# 1) Install CPU-only PyTorch FIRST (avoids ~2.5 GB CUDA download)
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu

# 2) Install all project dependencies
python -m pip install -r requirements.txt

# 3) Create private .env from template (edit locally; never commit)
Copy-Item .env.example .env

# 4) Generate a secure JWT_SECRET_KEY (paste output into backend\.env)
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

### Step 2 — Run Backend Server
```powershell
cd D:\ResearchHub-AI\backend
.\venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --port 8001
```
- Health check: `http://127.0.0.1:8001/api/health`
- Interactive Swagger docs: `http://127.0.0.1:8001/docs`

### Step 3 — Frontend Setup & Run (`D:\ResearchHub-AI\frontend`)
```powershell
cd D:\ResearchHub-AI\frontend
npm install

# Approve esbuild postinstall if npm 11 prompts during build:
# npm install-scripts approve esbuild

npm run build    # Verify production build
npm run dev      # Start dev server at http://localhost:5173
```

---

## 5. Configuration Reference

### `backend\.env` (Template: [backend/.env.example](file:///D:/ResearchHub-AI/backend/.env.example))

| Variable | Default / Format | Purpose |
|---|---|---|
| `APP_NAME` | `ResearchHub AI` | API title |
| `API_HOST` / `API_PORT` | `127.0.0.1` / `8001` | Local Uvicorn binding |
| `FRONTEND_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Allowed CORS origins (add `5175` if needed) |
| `MONGODB_URI` | `mongodb+srv://...` | Private MongoDB Atlas connection string |
| `MONGODB_DB_NAME` | `researchhub_ai` | Primary application database |
| `JWT_SECRET_KEY` | 32+ random chars | Signing key for JWT access tokens |
| `JWT_ALGORITHM` | `HS256` | JWT signing algorithm |
| `JWT_ACCESS_TOKEN_EXPIRE_MINUTES` | `60` | Token lifetime |
| `GEMINI_API_KEY` | *(private)* | Google AI Studio API key |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Current Gemini model name |
| `EMBEDDING_MODEL_NAME` | `sentence-transformers/all-MiniLM-L6-v2` | Local CPU embedding model |
| `ARXIV_API_BASE_URL` | `https://export.arxiv.org/api/query` | Official arXiv Atom endpoint |
| `SEMANTIC_SCHOLAR_API_BASE_URL` | `https://api.semanticscholar.org/graph/v1` | Official Semantic Scholar endpoint |
| `SEMANTIC_SCHOLAR_API_KEY` | *(optional)* | Optional while key approval is pending |
| `STORAGE_BASE_DIR` | `data` | Persistent storage root under `backend\` |
| `UPLOAD_DIR` | `data/uploads` | Permanent user-isolated PDF storage |
| `FAISS_INDEX_DIR` | `data/vector_db` | Permanent user-isolated FAISS storage |
| `MAX_UPLOAD_SIZE_MB` | `20` | Max PDF size per uploaded file |

### `frontend\.env` (Optional — defaults to `http://127.0.0.1:8001`)
```env
VITE_API_BASE_URL=http://127.0.0.1:8001
```

---

## 6. MongoDB Collections (`researchhub_ai`)

All collections enforce per-user isolation via `user_id` and indexed timestamps ([indexes.py](file:///D:/ResearchHub-AI/backend/app/db/indexes.py)):

- **`users`** — unique `email`, `full_name`, `password_hash`, `ai_preferences`, timestamps
- **`papers`** — uploaded PDF metadata & saved external paper metadata (`source_type`: `"uploaded"` | `"discovered"`), status, `page_count`, `chunk_count`, `faiss_indexed` *(no raw PDF binaries)*
- **`paper_chunks`** — unique `(user_id, paper_id, chunk_id)`, `page_number`, `text`, `vector_id` *(no binary vectors)*
- **`paper_analyses`** — 10-section structured Gemini analyses + page citations *(powers Dashboard "Analyzed Papers" count)*
- **`conversations`** & **`messages`** — RAG chat threads, citations, `not_found` flag
- **`comparisons`**, **`research_gaps`**, **`contradictions`** — saved multi-paper intelligence outputs
- **`research_ideas`**, **`methodology_reports`**, **`research_trends`** — saved discovery & metadata trend snapshots
- **`saved_research`**, **`proposals`**, **`activity_history`** — bookmarked insights, editable proposals, chronological audit log

---

## 7. API Endpoints Summary (All JWT-Protected Except `/`, `/api/health`, `/api/auth/register|login`)

| Module | Prefix | Key Endpoints |
|---|---|---|
| Health | `/` | `GET /`, `GET /api/health` |
| Auth | `/api/auth` | `POST /register`, `POST /login`, `GET /me` |
| Dashboard | `/api/dashboard` | `GET ""?days=7\|14\|30`, `GET /stats`, `GET /activity-chart`, `GET /recent-papers`, `GET /recent-activities` |
| Discover | `/api/discover` | `GET /search`, `POST /save` |
| Upload & Library | `/api/papers` | `POST /upload`, `GET /uploads`, `GET /library`, `GET /{id}`, `GET /{id}/status`, `GET /{id}/file`, `POST /{id}/reprocess`, `DELETE /{id}` |
| Paper Analysis | `/api/analysis` | `GET ""`, `GET /{id}`, `POST /run`, `DELETE /{id}` |
| Ask AI (RAG) | `/api/chat` | `GET /conversations`, `GET /conversations/{id}/messages`, `POST /ask`, `DELETE /conversations/{id}` |
| Compare | `/api/compare` | `GET ""`, `GET /{id}`, `POST /run`, `DELETE /{id}` |
| Research Gaps | `/api/research-gaps` | `GET ""`, `POST /run`, `DELETE /{id}` |
| Contradictions | `/api/contradictions` | `GET ""`, `POST /run`, `DELETE /{id}` |
| Research Ideas | `/api/research-ideas` | `GET ""`, `POST /generate`, `DELETE /{id}` |
| Methodology | `/api/methodology` | `GET ""`, `POST /generate`, `DELETE /{id}` |
| Trends | `/api/trends` | `GET ""?mode=library\|discover&topic=...` |
| Knowledge Graph | `/api/knowledge-graph` | `GET ""` |
| Proposals | `/api/proposals` | `GET ""`, `POST /generate`, `PUT /{id}`, `DELETE /{id}`, `GET /{id}/export/{pdf\|docx}` |
| Saved Research | `/api/saved-research` | `GET ""`, `POST ""`, `DELETE /{id}` |
| History | `/api/history` | `GET ""?action=...&date_from=...&date_to=...` |
| Settings | `/api/settings` | `GET /summary`, `PUT /profile`, `PUT /password`, `PUT /preferences`, `DELETE /history` |

---

## 8. Key Architectural Decisions

| Decision | Rationale | Trade-off / Note |
|---|---|---|
| **MongoDB + Local Disk Split** | Avoids MongoDB 16 MB document limit; keeps queries fast | PDFs & FAISS live in `backend/data/`; use cloud object storage (S3/R2) for multi-server deployment |
| **Per-User FAISS Indexes** | Physically isolates vector files (`vector_db/<user_id>/`) so users can never cross-query data | Index rebuilds atomically on paper deletion |
| **CPU-Only PyTorch** | Small install (~132 MB), works reliably on standard student laptops without CUDA GPUs | First PDF upload/embedding takes ~2–5s extra on CPU |
| **Lazy Imports for Heavy Libs** | Defers `numpy`, `PyMuPDF`, `faiss`, and `sentence-transformers` until needed | FastAPI server boots instantly even in minimal environments |
| **Direct `bcrypt` Hashing** | Chosen explicitly for Python 3.12 compatibility (avoids unmaintained `passlib`) & preserves existing user hashes | Password max length enforced at 72 UTF-8 bytes |
| **`google-genai` SDK + `gemini-3.5-flash-lite`** | Current official SDK; `gemini-2.5-flash` returned `404` for new accounts | Added 1-time automatic retry + clear error messages on transient `503`/`429` spikes |
| **Async `BackgroundTasks` + Polling** | Prevents upload timeouts and exposes real `processing → completed / ocr_required / failed` states | In-process task runner; switch to Celery/Redis for high concurrency |
| **Custom Interactive SVG Graph** | Zero extra heavy graph dependencies; strictly draws edges backed by shared metadata | Best suited for tens to low hundreds of papers |
| **Analyzed Count from `paper_analyses`** | Never counts a PDF as analyzed merely because extraction finished | Distinct `paper_id` count avoids double-counting re-analyses |
| **Isolated Real Integration Tests** | Live tests strictly target `researchhub_ai_test` (opt-in flag) | Never modifies or deletes real data in `researchhub_ai` |

---

## 9. Testing & Verification Status

### Run Commands
```powershell
cd D:\ResearchHub-AI\backend
.\venv\Scripts\Activate.ps1

# Unit & API guard tests (20 tests, offline-safe)
python -m pytest

# Live integration tests against researchhub_ai_test (3 tests)
$env:RUN_REAL_INTEGRATION_TESTS="1"
python -m pytest tests/test_integration_real.py -v
```

### Latest Observed Results
- **Unit & API Smoke Tests:** `20 passed, 3 skipped` (`10.49s`) — all 4 test files green (deprecated `HTTP_422_UNPROCESSABLE_ENTITY` warning now fixed).
- **`test_real_mongodb_atlas_crud_and_isolation`:** **PASSED** (live Atlas CRUD + cross-user isolation in `researchhub_ai_test`).
- **`test_real_pdf_embeddings_and_faiss_persistence`:** **PASSED** (real PyMuPDF + CPU `all-MiniLM-L6-v2` + persistent FAISS + semantic page #1 ranking).
- **`test_real_gemini_structured_json`:** Hit transient Google **`503 UNAVAILABLE`** (high demand) after updating from `gemini-2.5-flash` (`404`) → `gemini-3.5-flash-lite`; retry logic added — re-run to confirm `PASSED`.
- **Frontend Production Build:** Run `npm run build` in `D:\ResearchHub-AI\frontend` to confirm after latest module additions.

---

## 10. Security Controls

- JWT Bearer authentication enforced on all private endpoints; invalid/expired tokens trigger automatic frontend logout.
- Strict per-user `user_id` ownership checks on MongoDB queries, PDF downloads, re-indexing, deletions, and FAISS vector lookups (client-supplied `user_id` values are never trusted).
- Upload hardening: `.pdf` extension check, `%PDF-` magic header check, PyMuPDF integrity check, file size cap, UUID storage filenames, and resolved path traversal guards.
- Secrets stay exclusively inside `backend\.env` (gitignored); `storage_path` and `password_hash` are stripped from API responses.
- Registration validates email format, unique MongoDB email index, `bcrypt` hashing, and clears navigation state on browser refresh so neither email nor password lingers.

---

## 11. Future Scope

1. **OCR Support for Scanned PDFs** — integrate Tesseract / PaddleOCR worker pipeline to convert `ocr_required` PDFs into searchable, chunked text.
2. **Semantic Scholar API Key Activation** — plug approved key into `SEMANTIC_SCHOLAR_API_KEY` for higher rate limits and citation-graph enrichment.
3. **Hybrid Retrieval & Reranking** — combine dense FAISS cosine search with BM25 lexical search and cross-encoder reranking for higher RAG recall.
4. **Streaming AI Responses** — Server-Sent Events (SSE) for live token streaming in Ask AI and Paper Analysis.
5. **Citation Formatting & Export** — automated BibTeX, IEEE, and APA reference generation from verified metadata.
6. **Frontend Code-Splitting & E2E Tests** — lazy-loaded React routes (reducing >500 kB Vite bundle warning) plus Playwright end-to-end tests.
7. **Production Deployment & Scaling** — Docker Compose, managed task queue (Celery/Redis) for PDF ingestion, and cloud object storage (S3/R2) replacing local disk.
8. **Collaborative Research Workspaces** — team libraries, shared paper annotations, and role-based access control.
