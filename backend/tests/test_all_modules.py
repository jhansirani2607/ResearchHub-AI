"""Integration smoke tests verifying all 17 module routers are wired and protected."""

from fastapi.testclient import TestClient

from app.main import app
from app.routers.discover import _dedupe_papers, _parse_arxiv_xml
from app.routers.trends import _compute_trends

client = TestClient(app)


def test_health_exposes_gemini_and_db_flags():
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert "gemini_configured" in body
    assert "jwt_configured" in body
    assert body["database"] in {"connected", "disconnected"}


def test_all_protected_module_endpoints_require_auth():
    app.dependency_overrides.clear()
    protected_gets = [
        "/api/dashboard",
        "/api/discover/search?q=transformers",
        "/api/papers/library",
        "/api/papers/uploads",
        "/api/analysis",
        "/api/chat/conversations",
        "/api/compare",
        "/api/research-gaps",
        "/api/contradictions",
        "/api/research-ideas",
        "/api/methodology",
        "/api/trends",
        "/api/knowledge-graph",
        "/api/proposals",
        "/api/saved-research",
        "/api/history",
        "/api/settings/summary",
    ]
    for path in protected_gets:
        resp = client.get(path)
        assert resp.status_code == 401, f"Expected 401 on {path}, got {resp.status_code}"


def test_arxiv_xml_parser_and_deduplication():
    sample_xml = """<?xml version="1.0" encoding="UTF-8"?>
    <feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom">
      <entry>
        <id>http://arxiv.org/abs/1706.03762v7</id>
        <published>2017-06-12T17:57:34Z</published>
        <title>Attention Is All You Need</title>
        <summary>We propose the Transformer architecture.</summary>
        <author><name>Ashish Vaswani</name></author>
        <link title="pdf" href="http://arxiv.org/pdf/1706.03762v7"/>
      </entry>
    </feed>"""
    parsed = _parse_arxiv_xml(sample_xml)
    assert len(parsed) == 1
    assert parsed[0]["title"] == "Attention Is All You Need"
    assert parsed[0]["year"] == 2017
    assert parsed[0]["source"] == "arXiv"

    deduped = _dedupe_papers([parsed[0], {**parsed[0], "source": "Semantic Scholar"}])
    assert len(deduped) == 1


def test_trends_calculation_uses_real_input_metadata_only():
    papers = [
        {
            "title": "Transformer RAG Systems",
            "abstract": "We evaluate BERT and FAISS retrieval.",
            "authors": ["Alice Smith"],
            "year": 2024,
        },
        {
            "title": "Efficient RAG Indexing",
            "abstract": "Using FAISS with transformer models.",
            "authors": ["Alice Smith", "Bob Lee"],
            "year": 2025,
        },
    ]
    result = _compute_trends(papers, dataset_source="Test Set", topic="RAG")
    assert result["dataset_size"] == 2
    assert result["date_range"] == "2024–2025"
    assert result["publications_by_year"] == [
        {"year": "2024", "count": 1},
        {"year": "2025", "count": 1},
    ]
    assert result["author_trends"][0] == {"name": "Alice Smith", "count": 2}
