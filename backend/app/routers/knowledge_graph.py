import re
from typing import Any

from fastapi import APIRouter, Depends

from app.core.security import get_current_user
from app.db.mongo import get_database

router = APIRouter(prefix="/api/knowledge-graph", tags=["Research Knowledge Graph"])

STOPWORDS = {
    "the", "and", "for", "with", "that", "this", "from", "using", "based",
    "paper", "study", "model", "models", "method", "approach", "analysis",
    "learning", "research", "system", "systems", "data", "results",
}

ALGO_KEYWORDS = [
    "transformer", "bert", "gpt", "lstm", "cnn", "rnn", "gnn", "resnet",
    "faiss", "rag", "xgboost", "random forest", "svm", "diffusion", "autoencoder",
]

DATASET_KEYWORDS = [
    "imagenet", "cifar", "mnist", "squad", "glue", "mmlu", "coco", "pubmed",
    "arxiv", "wikipedia", "mimic", "imdb", "wmt", "librispeech",
]


def _extract_terms(text: str, vocab: list[str]) -> set[str]:
    lowered = (text or "").lower()
    return {term for term in vocab if re.search(rf"\b{re.escape(term)}\b", lowered)}


def _extract_topics(title: str) -> set[str]:
    tokens = re.findall(r"[a-z]{5,}", (title or "").lower())
    return {t for t in tokens if t not in STOPWORDS}


@router.get("")
def get_knowledge_graph(
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Builds a paper relationship graph STRICTLY from verified metadata & text.

    Never fabricates edges without shared authors, topics, algorithms, or datasets.
    """
    db = get_database()
    user_id = str(current_user["_id"])

    papers = list(
        db["papers"].find(
            {"user_id": user_id},
            {
                "title": 1,
                "authors": 1,
                "abstract": 1,
                "year": 1,
                "status": 1,
                "source_type": 1,
                "source": 1,
            },
        )
    )

    if not papers:
        return {"nodes": [], "edges": [], "paper_count": 0, "edge_count": 0}

    # Build lightweight per-paper feature sets from actual metadata + first chunks
    features: list[dict[str, Any]] = []
    nodes: list[dict[str, Any]] = []

    for doc in papers:
        pid = str(doc["_id"])
        title = doc.get("title") or "Untitled Paper"
        authors = {a.strip().lower(): a.strip() for a in (doc.get("authors") or []) if a.strip()}

        chunk_texts = " ".join(
            (c.get("text") or "")
            for c in db["paper_chunks"].find(
                {"user_id": user_id, "paper_id": pid}, {"text": 1}
            ).limit(4)
        )
        combined_text = f"{title} {doc.get('abstract') or ''} {chunk_texts[:4000]}"

        algos = _extract_terms(combined_text, ALGO_KEYWORDS)
        datasets = _extract_terms(combined_text, DATASET_KEYWORDS)
        topics = _extract_topics(title)

        features.append(
            {
                "id": pid,
                "title": title,
                "authors": authors,
                "algos": algos,
                "datasets": datasets,
                "topics": topics,
            }
        )
        nodes.append(
            {
                "id": pid,
                "title": title,
                "year": doc.get("year"),
                "status": doc.get("status") or "unknown",
                "source_type": doc.get("source_type") or "uploaded",
                "source": doc.get("source") or "Upload",
                "authors": list(authors.values()),
                "algorithms": sorted(a.upper() if len(a) <= 4 else a.title() for a in algos),
                "datasets": sorted(d.upper() if len(d) <= 4 else d.title() for d in datasets),
            }
        )

    edges: list[dict[str, Any]] = []
    for i in range(len(features)):
        for j in range(i + 1, len(features)):
            a, b = features[i], features[j]
            shared_authors = [a["authors"][k] for k in (set(a["authors"]) & set(b["authors"]))]
            shared_algos = sorted(a["algos"] & b["algos"])
            shared_datasets = sorted(a["datasets"] & b["datasets"])
            shared_topics = sorted(a["topics"] & b["topics"])

            evidence: list[dict[str, Any]] = []
            if shared_authors:
                evidence.append({"type": "author", "label": "Shared Authors", "values": shared_authors})
            if shared_algos:
                evidence.append(
                    {
                        "type": "algorithm",
                        "label": "Shared Algorithms",
                        "values": [x.upper() if len(x) <= 4 else x.title() for x in shared_algos],
                    }
                )
            if shared_datasets:
                evidence.append(
                    {
                        "type": "dataset",
                        "label": "Shared Datasets",
                        "values": [x.upper() if len(x) <= 4 else x.title() for x in shared_datasets],
                    }
                )
            if shared_topics:
                evidence.append(
                    {
                        "type": "topic",
                        "label": "Shared Topics",
                        "values": [t.title() for t in shared_topics[:5]],
                    }
                )

            if evidence:
                edges.append(
                    {
                        "id": f"{a['id']}__{b['id']}",
                        "source": a["id"],
                        "target": b["id"],
                        "weight": len(shared_authors) * 3 + len(shared_algos) * 2 + len(shared_datasets) * 2 + len(shared_topics),
                        "evidence": evidence,
                    }
                )

    return {
        "nodes": nodes,
        "edges": edges,
        "paper_count": len(nodes),
        "edge_count": len(edges),
    }
