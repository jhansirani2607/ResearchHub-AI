import logging
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.security import get_current_user
from app.db.mongo import get_database
from app.utils.activity import log_activity

router = APIRouter(prefix="/api/discover", tags=["Discover Papers"])
logger = logging.getLogger(__name__)

ATOM_NS = {"atom": "http://www.w3.org/2005/Atom", "arxiv": "http://arxiv.org/schemas/atom"}


def _normalize_title_key(title: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (title or "").lower())


def _dedupe_papers(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    seen_keys: set[str] = set()
    unique: list[dict[str, Any]] = []

    for paper in items:
        key = _normalize_title_key(paper.get("title", ""))
        if not key:
            continue
        if key in seen_keys:
            continue
        seen_keys.add(key)
        unique.append(paper)
    return unique


def _parse_arxiv_xml(xml_text: str) -> list[dict[str, Any]]:
    root = ET.fromstring(xml_text)
    papers: list[dict[str, Any]] = []

    for entry in root.findall("atom:entry", ATOM_NS):
        title = " ".join((entry.findtext("atom:title", "", ATOM_NS) or "").split())
        abstract = " ".join((entry.findtext("atom:summary", "", ATOM_NS) or "").split())
        raw_id = (entry.findtext("atom:id", "", ATOM_NS) or "").strip()
        published = (entry.findtext("atom:published", "", ATOM_NS) or "").strip()
        year = int(published[:4]) if len(published) >= 4 and published[:4].isdigit() else None
        authors = [
            " ".join((a.findtext("atom:name", "", ATOM_NS) or "").split())
            for a in entry.findall("atom:author", ATOM_NS)
        ]
        authors = [a for a in authors if a]

        pdf_url = None
        for link in entry.findall("atom:link", ATOM_NS):
            if link.attrib.get("title") == "pdf":
                pdf_url = link.attrib.get("href")
                break

        venue = (entry.findtext("arxiv:journal_ref", "", ATOM_NS) or "").strip() or "arXiv"
        if not title:
            continue

        papers.append(
            {
                "external_id": raw_id,
                "title": title,
                "authors": authors,
                "abstract": abstract,
                "year": year,
                "venue": venue,
                "source": "arXiv",
                "url": raw_id,
                "pdf_url": pdf_url,
                "citation_count": None,
            }
        )
    return papers


async def _fetch_arxiv(
    query: str,
    start: int,
    max_results: int,
    sort: str,
) -> tuple[list[dict[str, Any]], str | None]:
    sort_by = "submittedDate" if sort == "year" else "relevance"
    params = {
        "search_query": f"all:{query}",
        "start": start,
        "max_results": max_results,
        "sortBy": sort_by,
        "sortOrder": "descending",
    }
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(settings.arxiv_api_base_url, params=params)
            resp.raise_for_status()
            return _parse_arxiv_xml(resp.text), None
    except Exception as exc:
        logger.warning("arXiv API error: %s", exc)
        return [], f"arXiv search temporarily unavailable ({exc.__class__.__name__})."


async def _fetch_semantic_scholar(
    query: str,
    offset: int,
    limit: int,
    year_from: int | None,
    year_to: int | None,
) -> tuple[list[dict[str, Any]], str | None]:
    url = f"{settings.semantic_scholar_api_base_url}/paper/search"
    params: dict[str, Any] = {
        "query": query,
        "offset": offset,
        "limit": limit,
        "fields": "paperId,title,abstract,authors,year,venue,url,openAccessPdf,citationCount",
    }
    if year_from and year_to:
        params["year"] = f"{year_from}-{year_to}"
    elif year_from:
        params["year"] = f"{year_from}-"
    elif year_to:
        params["year"] = f"-{year_to}"

    headers: dict[str, str] = {}
    if settings.semantic_scholar_api_key:
        headers["x-api-key"] = settings.semantic_scholar_api_key

    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(url, params=params, headers=headers)
            if resp.status_code == 429:
                return [], (
                    "Semantic Scholar rate limit reached (API key approval pending). "
                    "Showing arXiv results."
                )
            resp.raise_for_status()
            data = resp.json()
            raw_items = data.get("data") or []
            papers: list[dict[str, Any]] = []
            for item in raw_items:
                title = (item.get("title") or "").strip()
                if not title:
                    continue
                open_pdf = item.get("openAccessPdf") or {}
                papers.append(
                    {
                        "external_id": item.get("paperId") or "",
                        "title": title,
                        "authors": [
                            a.get("name", "") for a in (item.get("authors") or []) if a.get("name")
                        ],
                        "abstract": (item.get("abstract") or "").strip(),
                        "year": item.get("year"),
                        "venue": (item.get("venue") or "").strip() or "Semantic Scholar",
                        "source": "Semantic Scholar",
                        "url": item.get("url") or "",
                        "pdf_url": open_pdf.get("url"),
                        "citation_count": item.get("citationCount"),
                    }
                )
            return papers, None
    except Exception as exc:
        logger.warning("Semantic Scholar API error: %s", exc)
        return [], (
            "Semantic Scholar is temporarily unavailable. Showing results from other available sources."
        )


@router.get("/search")
async def discover_papers(
    q: str = Query(..., min_length=2, max_length=200),
    page: int = Query(default=1, ge=1, le=20),
    page_size: int = Query(default=10, ge=5, le=25),
    source: str = Query(default="all"),
    year_from: int | None = Query(default=None, ge=1900, le=2100),
    year_to: int | None = Query(default=None, ge=1900, le=2100),
    author: str | None = Query(default=None, max_length=120),
    sort: str = Query(default="relevance"),
    _current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Searches real academic metadata from arXiv and Semantic Scholar with deduplication."""
    query = q.strip()
    offset = (page - 1) * page_size
    warnings: list[str] = []
    combined: list[dict[str, Any]] = []

    src = (source or "all").lower()
    if src in {"all", "arxiv"}:
        arxiv_items, warn = await _fetch_arxiv(
            query=query,
            start=offset,
            max_results=page_size,
            sort=sort,
        )
        combined.extend(arxiv_items)
        if warn:
            warnings.append(warn)

    if src in {"all", "semantic_scholar"}:
        s2_items, warn = await _fetch_semantic_scholar(
            query=query,
            offset=offset,
            limit=page_size,
            year_from=year_from,
            year_to=year_to,
        )
        combined.extend(s2_items)
        if warn:
            warnings.append(warn)

    results = _dedupe_papers(combined)

    # Apply year & author filters cleanly on merged results
    if year_from:
        results = [p for p in results if p.get("year") and p["year"] >= year_from]
    if year_to:
        results = [p for p in results if p.get("year") and p["year"] <= year_to]
    if author and author.strip():
        needle = author.strip().lower()
        results = [
            p
            for p in results
            if any(needle in a.lower() for a in (p.get("authors") or []))
        ]

    if sort == "year":
        results.sort(key=lambda p: p.get("year") or 0, reverse=True)

    return {
        "query": query,
        "page": page,
        "page_size": page_size,
        "total_returned": len(results),
        "warnings": warnings,
        "results": results,
    }


class SaveDiscoveredPaperRequest(BaseModel):
    external_id: str | None = None
    title: str = Field(..., min_length=2, max_length=500)
    authors: list[str] = Field(default_factory=list)
    abstract: str = ""
    year: int | None = None
    venue: str | None = None
    source: str = "arXiv"
    url: str | None = None
    pdf_url: str | None = None


@router.post("/save", status_code=status.HTTP_201_CREATED)
def save_discovered_paper(
    payload: SaveDiscoveredPaperRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Saves an external paper's metadata into the user's My Library (`papers` collection)."""
    db = get_database()
    user_id = str(current_user["_id"])

    existing = db["papers"].find_one(
        {
            "user_id": user_id,
            "title": payload.title.strip(),
            "source_type": "discovered",
        }
    )
    if existing:
        return {
            "id": str(existing["_id"]),
            "message": "Paper is already saved in My Library.",
            "already_saved": True,
        }

    now = datetime.now(timezone.utc)
    doc = {
        "user_id": user_id,
        "title": payload.title.strip(),
        "authors": payload.authors,
        "abstract": payload.abstract,
        "year": payload.year,
        "venue": payload.venue or payload.source,
        "source": payload.source,
        "external_id": payload.external_id,
        "url": payload.url,
        "pdf_url": payload.pdf_url,
        "file_name": f"{payload.source} (metadata)",
        "file_size": 0,
        "source_type": "discovered",
        "status": "saved",
        "page_count": 0,
        "chunk_count": 0,
        "faiss_indexed": False,
        "uploaded_at": now,
        "updated_at": now,
    }
    inserted = db["papers"].insert_one(doc)
    log_activity(
        db=db,
        user_id=user_id,
        action="research_saved",
        title=f"Saved paper: {payload.title[:60]}",
        metadata={"paper_id": str(inserted.inserted_id), "source": payload.source},
    )
    return {
        "id": str(inserted.inserted_id),
        "message": "Saved to My Library.",
        "already_saved": False,
    }
