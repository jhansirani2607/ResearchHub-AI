import json
import logging
import re
import time
from typing import Any

from fastapi import HTTPException, status

from app.core.config import is_gemini_configured, settings

logger = logging.getLogger(__name__)


def _extract_json_payload(raw_text: str) -> dict[str, Any]:
    """Safely parses JSON from a Gemini response (strips optional code fences)."""
    cleaned = (raw_text or "").strip()
    if not cleaned:
        raise ValueError("Model returned an empty response.")

    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned, re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start == -1 or end == -1 or end <= start:
            raise
        parsed = json.loads(cleaned[start : end + 1])

    if not isinstance(parsed, dict):
        raise ValueError("Expected a JSON object from the AI model.")
    return parsed


def _get_client():
    if not is_gemini_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "GEMINI_API_KEY is not configured in backend/.env. "
                "Add your Gemini API key locally and restart the backend server."
            ),
        )
    try:
        from google import genai
    except ImportError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "google-genai SDK is not installed in backend/venv. "
                "Run: python -m pip install -r requirements.txt"
            ),
        ) from exc

    return genai.Client(api_key=settings.gemini_api_key)


def _call_model_with_retry(
    client: Any,
    model: str,
    contents: str,
    config: Any,
    max_attempts: int = 2,
) -> Any:
    """Retries once on transient Gemini 503 high-demand spikes."""
    last_exc: Exception | None = None
    for attempt in range(max_attempts):
        try:
            return client.models.generate_content(
                model=model,
                contents=contents,
                config=config,
            )
        except Exception as exc:
            last_exc = exc
            err_text = str(exc)
            is_transient = "503" in err_text or "UNAVAILABLE" in err_text
            if is_transient and attempt < max_attempts - 1:
                logger.warning("Gemini transient 503 spike; retrying once in 2s...")
                time.sleep(2.0)
                continue
            raise
    raise last_exc  # pragma: no cover


def _gemini_http_error(exc: Exception) -> HTTPException:
    err_text = str(exc)
    if "503" in err_text or "UNAVAILABLE" in err_text:
        return HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gemini is temporarily busy due to high demand. Please retry in a few seconds.",
        )
    if "429" in err_text or "RESOURCE_EXHAUSTED" in err_text:
        return HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Gemini rate limit or quota reached. Please wait briefly and try again.",
        )
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail=f"AI service request failed ({exc.__class__.__name__}). Check your Gemini API key, model name, or quota.",
    )


def generate_text(
    prompt: str,
    system_instruction: str | None = None,
    temperature: float = 0.2,
) -> str:
    """Calls Gemini using the official google-genai SDK and returns text."""
    client = _get_client()
    try:
        from google.genai import types

        config = types.GenerateContentConfig(
            temperature=temperature,
            system_instruction=system_instruction,
        )
        response = _call_model_with_retry(
            client=client,
            model=settings.gemini_model,
            contents=prompt,
            config=config,
        )
        text = getattr(response, "text", None) or ""
        if not text.strip():
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Gemini returned an empty response. Please try again.",
            )
        return text.strip()
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Gemini API error: %s", exc)
        raise _gemini_http_error(exc) from exc


def generate_json(
    prompt: str,
    system_instruction: str | None = None,
    temperature: float = 0.15,
) -> dict[str, Any]:
    """Calls Gemini requesting JSON output and parses it safely into a dict."""
    client = _get_client()
    try:
        from google.genai import types

        config = types.GenerateContentConfig(
            temperature=temperature,
            system_instruction=system_instruction,
            response_mime_type="application/json",
        )
        response = _call_model_with_retry(
            client=client,
            model=settings.gemini_model,
            contents=prompt,
            config=config,
        )
        raw_text = getattr(response, "text", None) or ""
        return _extract_json_payload(raw_text)
    except HTTPException:
        raise
    except ValueError as exc:
        logger.warning("Gemini JSON parse error: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The AI model returned an invalid structured response. Please retry.",
        ) from exc
    except Exception as exc:
        logger.error("Gemini API JSON error: %s", exc)
        raise _gemini_http_error(exc) from exc


def preference_instruction(ai_preferences: dict[str, Any] | None) -> str:
    """Translates saved user AI preferences into clean prompt guidance."""
    prefs = ai_preferences or {}
    detail = prefs.get("response_detail", "balanced")
    citation_style = prefs.get("citation_style", "page_numbers")

    detail_map = {
        "concise": "Keep explanations concise and scannable.",
        "balanced": "Provide clear, balanced academic explanations.",
        "detailed": "Provide thorough, detailed technical explanations.",
    }
    citation_map = {
        "page_numbers": "Always cite source paper title and page number (e.g., [Paper Title, p. X]).",
        "minimal": "Cite source paper and page briefly in parentheses.",
    }
    return f"{detail_map.get(detail, detail_map['balanced'])} {citation_map.get(citation_style, citation_map['page_numbers'])}"
