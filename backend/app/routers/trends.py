import re
from collections import Counter
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, Query

from app.core.security import get_current_user
from app.db.mongo import get_database
from app.routers.discover import _dedupe_papers, _fetch_arxiv, _fetch_semantic_scholar

router = APIRouter(prefix="/api/trends", tags=["Research Trend Analysis"])

STOPWORDS = {
    "the", "and", "for", "with", "that", "this", "from", "are", "using", "based",
    "via", "into", "over", "under", "our", "their", "have", "has", "been", "were",
    "was", "can", "will", "not", "more", "than", "such", "also", "which", "both",
    "these", "those", "between", "through", "paper", "study", "model", "models",
    "method", "methods", "approach", "approaches", "results", "data", "system",
    "systems", "learning", "analysis", "research", "performance", "propose",
    "proposed", "show", "shows", "new", "large", "high", "task", "tasks",
}

KNOWN_ALGORITHMS = [
    "transformer", "bert", "gpt", "lstm", "cnn", "rnn", "resnet", "gnn",
    "random forest", "xgboost", "svm", "logistic regression", "naive bayes",
    "k-means", "faiss", "rag", "diffusion", "autoencoder", "gan", "mlp",
    "q-learning", "ppo", "decision tree", "gradient boosting", "llama",
]


def _compute_trends(papers: list[dict[str, Any]], dataset_source: str, topic: str | None) -> dict[str, Any]:
    year_counts: Counter[int] = Counter()
    author_counts: Counter[str] = Counter()
    keyword_counts: Counter[str] = Counter()
    algo_counts: Counter[str] = Counter()
    topic_counts: Counter[str] = Counter()

    for paper in papers:
        year = paper.get("year")
        if isinstance(year, int) and 1900 <= year <= 2100:
            year_counts[year] += 1

        for author in paper.get("authors") or []:
            cleaned_author = author.strip()
            if cleaned_author:
                author_counts[cleaned_author] += 1

        text = f"{paper.get('title') or ''} {paper.get('abstract') or ''}".lower()
        for algo in KNOWN_ALGORITHMS:
            if re.search(rf"\b{re.escape(algo)}\b", text):
                algo_counts[algo.upper() if len(algo) <= 4 else algo.title()] += 1

        tokens = re.findall(r"[a-z]{4,}", text)
        for token in set(tokens):
            if token not in STOPWORDS:
                keyword_counts[token] += 1

        title_tokens = re.findall(r"[a-z]{4,}", (paper.get("title") or "").lower())
        for token in set(title_tokens):
            if token not in STOPWORDS:
                topic_counts[token.title()] += 1

    years = sorted(year_counts.keys())
    publications_by_year = [{"year": str(y), "count": year_counts[y]} for y in years]
    date_range = f"{years[0]}–{years[-1]}" if years else "Unavailable"

    # Emerging areas: topics appearing primarily in the latest 2 years of the retrieved set
    emerging_areas: list[dict[str, Any]] = []
    if len(years) >= 2:
        recent_cutoff = years[-2]
        recent_counter: Counter[str] = Counter()
        for paper in papers:
            if isinstance(paper.get("year"), int) and paper["year"] >= recent_cutoff:
                for token in set(re.findall(r"[a-z]{4,}", (paper.get("title") or "").lower())):
                    if token not in STOPWORDS:
                        recent_counter[token.title()] += 1
        emerging_areas = [
            {"topic": k, "count": v} for k, v in recent_counter.most_common(8)
        ]

    return {
        "dataset_source": dataset_source,
        "topic": topic,
        "dataset_size": len(papers),
        "date_range": date_range,
        "computed_at": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "publications_by_year": publications_by_year,
        "popular_topics": [{"name": k, "count": v} for k, v in topic_counts.most_common(10)],
        "popular_algorithms": [{"name": k, "count": v} for k, v in algo_counts.most_common(10)],
        "common_keywords": [{"name": k, "count": v} for k, v in keyword_counts.most_common(12)],
        "author_trends": [{"name": k, "count": v} for k, v in author_counts.most_common(10)],
        "emerging_areas": emerging_areas,
    }


@router.get("")
async def get_research_trends(
    mode: str = Query(default="library"),
    topic: str | None = Query(default=None, max_length=200),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Calculates publication trends STRICTLY from real retrieved metadata."""
    db = get_database()
    user_id = str(current_user["_id"])
    warnings: list[str] = []

    if mode == "discover" and topic and topic.strip():
        query = topic.strip()
        arxiv_items, w1 = await _fetch_arxiv(query=query, start=0, max_results=25, sort="year")
        s2_items, w2 = await _fetch_semantic_scholar(
            query=query, offset=0, limit=20, year_from=None, year_to=None
        )
        if w1:
            warnings.append(w1)
        if w2:
            warnings.append(w2)
        papers = _dedupe_papers(arxiv_items + s2_items)
        result = _compute_trends(papers, dataset_source="arXiv & Semantic Scholar", topic=query)
        result["warnings"] = warnings
        if papers:
            db["research_trends"].insert_one(
                {"user_id": user_id, **result, "created_at": datetime.now(timezone.utc)}
            )
        return result

    # Default: user's actual My Library metadata
    library_docs = list(
        db["papers"].find(
            {"user_id": user_id},
            {"title": 1, "abstract": 1, "authors": 1, "year": 1, "uploaded_at": 1},
        )
    )
    papers = []
    for doc in library_docs:
        year = doc.get("year")
        if not year and isinstance(doc.get("uploaded_at"), datetime):
            year = doc["uploaded_at"].year
        papers.append(
            {
                "title": doc.get("title") or "",
                "abstract": doc.get("abstract") or "",
                "authors": doc.get("authors") or [],
                "year": year,
            }
        )
    result = _compute_trends(papers, dataset_source="My Library", topic=None)
    result["warnings"] = warnings
    return result
