from __future__ import annotations

import json
import logging
import re
import time
from uuid import uuid4

import httpx
from pydantic import BaseModel, Field, field_validator

from app.core.config import settings

logger = logging.getLogger("ai_service.chatbot.issue_country_perspective")

SOURCE_NAME = "brave-search-country-perspective-v2"

COUNTRY_PERSPECTIVE_TERMS: dict[str, list[str]] = {
    "KOR": ["대한민국", "한국", "South Korea", "Korea", "Korean", "Seoul"],
    "USA": ["미국", "United States", "U.S.", "US", "USA", "American", "Americans"],
    "JPN": ["일본", "日本", "Japan", "Japanese", "Tokyo"],
    "SAU": ["사우디", "사우디아라비아", "Saudi Arabia", "Saudi", "Riyadh"],
    "CHN": ["중국", "中国", "China", "Chinese", "Beijing"],
    "PRK": ["북한", "North Korea", "DPRK", "Pyongyang"],
    "RUS": ["러시아", "Россия", "Russia", "Russian", "Moscow"],
    "IRN": ["이란", "ایران", "Iran", "Iranian", "Tehran"],
    "ISR": ["이스라엘", "ישראל", "Israel", "Israeli"],
    "TWN": ["대만", "台灣", "台湾", "Taiwan", "Taiwanese", "Taipei"],
    "NLD": ["네덜란드", "Nederland", "Netherlands", "Dutch"],
    "DEU": ["독일", "Deutschland", "Germany", "German"],
    "FRA": ["프랑스", "France", "French", "Paris"],
    "GBR": ["영국", "United Kingdom", "UK", "Britain", "British", "London"],
    "IND": ["인도", "भारत", "India", "Indian", "New Delhi"],
    "VNM": ["베트남", "Việt Nam", "Vietnam", "Vietnamese", "Hanoi"],
}

COUNTRY_RESULT_DOMAIN_HINTS: dict[str, list[str]] = {
    "KOR": [".kr"],
    "JPN": [".jp"],
    "SAU": [".sa"],
    "CHN": [".cn"],
    "TWN": [".tw"],
    "RUS": [".ru"],
    "IRN": [".ir"],
    "ISR": [".il"],
    "NLD": [".nl"],
    "DEU": [".de"],
    "FRA": [".fr"],
    "GBR": [".uk"],
    "IND": [".in"],
    "VNM": [".vn"],
}


class IssuePerspectiveCountry(BaseModel):
    code: str
    name: str

    @field_validator("*", mode="before")
    @classmethod
    def normalize_text(cls, value: object) -> object:
        if not isinstance(value, str):
            return value
        return _normalize_space(value)


class IssuePerspectiveSource(BaseModel):
    title: str | None = None
    url: str | None = None
    sourceName: str | None = None
    publishedAt: str | None = None

    @field_validator("*", mode="before")
    @classmethod
    def normalize_optional_text(cls, value: object) -> object:
        if not isinstance(value, str):
            return value
        normalized = _normalize_space(value)
        return normalized or None


class IssueCountryPerspectiveRequest(BaseModel):
    countryCode: str | None = None
    issueId: str | None = None
    issueTitle: str
    issueSummary: str | None = None
    issueBackground: str | None = None
    targetCountry: IssuePerspectiveCountry
    question: str | None = None
    sources: list[IssuePerspectiveSource] = Field(default_factory=list)

    @field_validator("issueTitle", mode="before")
    @classmethod
    def normalize_issue_title(cls, value: object) -> str:
        if not isinstance(value, str):
            raise ValueError("issueTitle is required")
        normalized = _normalize_space(value)
        if not normalized:
            raise ValueError("issueTitle is required")
        return normalized

    @field_validator(
        "countryCode",
        "issueId",
        "issueSummary",
        "issueBackground",
        "question",
        mode="before",
    )
    @classmethod
    def normalize_optional_text(cls, value: object) -> object:
        if not isinstance(value, str):
            return value
        normalized = _normalize_space(value)
        return normalized or None


class IssueCountryPerspectiveAnswerSource(BaseModel):
    title: str
    url: str | None = None
    sourceName: str | None = None
    publishedAt: str | None = None
    description: str | None = None


class IssueCountryPerspectiveResponse(BaseModel):
    answerText: str
    speechText: str
    sources: list[IssueCountryPerspectiveAnswerSource] = Field(default_factory=list)
    source: str = SOURCE_NAME
    query: str | None = None


class IssueCountryPerspectiveServiceError(RuntimeError):
    """Raised when country perspective search or summarization fails."""


def answer_issue_country_perspective(
    request_payload: IssueCountryPerspectiveRequest,
    trace_id: str | None = None,
) -> IssueCountryPerspectiveResponse:
    started_at = time.perf_counter()
    queries = _build_search_queries(request_payload, trace_id=trace_id)
    query, search_results = _search_brave_with_fallbacks(
        request_payload,
        queries,
        trace_id=trace_id,
    )

    if not search_results:
        return _build_no_evidence_response(
            request_payload,
            query=" | ".join(queries),
        )

    answer_text = _summarize_with_llm(
        request_payload,
        search_results,
        trace_id=trace_id,
    )
    result = IssueCountryPerspectiveResponse(
        answerText=answer_text,
        speechText=_build_speech_text(answer_text),
        sources=search_results,
        query=query,
    )
    logger.info(
        "[chatbot][issue-country-perspective][%s] answer_done total_ms=%.1f query=%s sources=%s length=%s",
        trace_id or "-",
        (time.perf_counter() - started_at) * 1000,
        query,
        len(search_results),
        len(answer_text),
    )
    return result


def _search_brave(
    query: str,
    request_payload: IssueCountryPerspectiveRequest,
    trace_id: str | None = None,
) -> list[IssueCountryPerspectiveAnswerSource]:
    if not settings.brave_search_api_key.strip():
        raise IssueCountryPerspectiveServiceError("BRAVE_SEARCH_API_KEY is not configured.")

    started_at = time.perf_counter()
    locale = _search_locale_for_country(request_payload.targetCountry)
    try:
        with httpx.Client(
            timeout=settings.brave_search_timeout_seconds,
            follow_redirects=True,
        ) as client:
            response = client.get(
                settings.brave_search_url,
                params={
                    "q": query,
                    "count": max(1, min(settings.issue_country_perspective_max_results, 10)),
                    "search_lang": locale["search_lang"],
                    "country": locale["country"],
                    "safesearch": "moderate",
                    "text_decorations": "false",
                },
                headers={
                    "Accept": "application/json",
                    "X-Subscription-Token": settings.brave_search_api_key,
                },
            )
        response.raise_for_status()
        payload = response.json()
    except httpx.HTTPStatusError as exc:
        detail = exc.response.text[:300] if exc.response is not None else str(exc)
        raise IssueCountryPerspectiveServiceError(
            f"Brave Search HTTP error: {exc.response.status_code} {detail}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise IssueCountryPerspectiveServiceError("Brave Search read timeout.") from exc
    except httpx.RequestError as exc:
        raise IssueCountryPerspectiveServiceError(
            f"Brave Search connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise IssueCountryPerspectiveServiceError(
            "Brave Search returned malformed JSON payload."
        ) from exc

    raw_results = payload.get("web", {}).get("results", [])
    if not isinstance(raw_results, list):
        raw_results = []

    results: list[IssueCountryPerspectiveAnswerSource] = []
    seen_urls: set[str] = set()
    for item in raw_results:
        if not isinstance(item, dict):
            continue
        title = _cleanup_text(str(item.get("title") or ""))
        url = str(item.get("url") or "").strip() or None
        if not title or not url or url in seen_urls:
            continue
        seen_urls.add(url)
        results.append(
            IssueCountryPerspectiveAnswerSource(
                title=title,
                url=url,
                sourceName=_extract_source_name(url),
                publishedAt=_normalize_age(item.get("age")),
                description=_cleanup_text(str(item.get("description") or "")) or None,
            )
        )
        if len(results) >= settings.issue_country_perspective_max_results:
            break

    logger.info(
        "[chatbot][issue-country-perspective][%s] brave_search_done elapsed_ms=%.1f query=%s results=%s",
        trace_id or "-",
        (time.perf_counter() - started_at) * 1000,
        query,
        len(results),
    )
    return results


def _search_brave_with_fallbacks(
    request_payload: IssueCountryPerspectiveRequest,
    queries: list[str],
    trace_id: str | None = None,
) -> tuple[str, list[IssueCountryPerspectiveAnswerSource]]:
    first_query = queries[0] if queries else request_payload.issueTitle
    for query in queries:
        results = _search_brave(query, request_payload, trace_id=trace_id)
        filtered_results = _filter_country_perspective_results(request_payload, results)
        if filtered_results:
            return query, filtered_results
        if results:
            logger.info(
                "[chatbot][issue-country-perspective][%s] country_signal_filter_rejected query=%s raw_results=%s target_country=%s",
                trace_id or "-",
                query,
                len(results),
                request_payload.targetCountry.code,
            )
    return first_query, []


def _build_no_evidence_response(
    request_payload: IssueCountryPerspectiveRequest,
    query: str | None = None,
) -> IssueCountryPerspectiveResponse:
    answer_text = (
        f'"{request_payload.issueTitle}"에 대해 {request_payload.targetCountry.name} '
        "현지 반응이나 관점을 확인할 만한 외부 기사 근거를 찾지 못했습니다. "
        "일반 기사만으로는 해당 국가의 반응을 추정하지 않겠습니다."
    )
    return IssueCountryPerspectiveResponse(
        answerText=answer_text,
        speechText=_build_speech_text(answer_text),
        sources=[],
        query=query,
    )


def _filter_country_perspective_results(
    request_payload: IssueCountryPerspectiveRequest,
    results: list[IssueCountryPerspectiveAnswerSource],
) -> list[IssueCountryPerspectiveAnswerSource]:
    if not results:
        return []

    filtered: list[IssueCountryPerspectiveAnswerSource] = []
    for result in results:
        haystack = " ".join(
            part
            for part in [
                result.title,
                result.description,
                result.sourceName,
                result.url,
            ]
            if part
        )
        if _contains_target_country_signal(haystack, request_payload.targetCountry):
            filtered.append(result)

    return filtered[: settings.issue_country_perspective_max_results]


def _contains_target_country_signal(value: str, country: IssuePerspectiveCountry) -> bool:
    normalized = _normalize_space(value)
    if not normalized:
        return False

    country_code = country.code.upper()
    terms = COUNTRY_PERSPECTIVE_TERMS.get(country_code, [])
    for term in terms:
        if _contains_term(normalized, term):
            return True

    lowered = normalized.lower()
    for domain_hint in COUNTRY_RESULT_DOMAIN_HINTS.get(country_code, []):
        if domain_hint in lowered:
            return True

    return False


def _contains_term(value: str, term: str) -> bool:
    if not term:
        return False

    if re.fullmatch(r"[A-Za-z0-9.\s]+", term):
        pattern = r"(?<![A-Za-z0-9])" + re.escape(term).replace(r"\ ", r"\s+") + r"(?![A-Za-z0-9])"
        return re.search(pattern, value, flags=re.IGNORECASE) is not None

    return term.lower() in value.lower()


def _summarize_with_llm(
    request_payload: IssueCountryPerspectiveRequest,
    search_results: list[IssueCountryPerspectiveAnswerSource],
    trace_id: str | None = None,
) -> str:
    if settings.llm_provider.lower() == "stub":
        raise IssueCountryPerspectiveServiceError("LLM provider is set to stub.")
    if not settings.gms_key.strip():
        raise IssueCountryPerspectiveServiceError("GMS_KEY is not configured.")

    payload = {
        "model": settings.openai_issue_country_perspective_model,
        "reasoning_effort": settings.openai_issue_country_perspective_reasoning_effort,
        "max_completion_tokens": settings.openai_issue_country_perspective_max_completion_tokens,
        "messages": _build_messages(request_payload, search_results),
    }
    client_request_id = trace_id or str(uuid4())
    started_at = time.perf_counter()
    try:
        with httpx.Client(
            timeout=settings.openai_issue_country_perspective_timeout_seconds,
            follow_redirects=True,
        ) as client:
            response = client.post(
                settings.gms_chat_completions_url,
                json=payload,
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {settings.gms_key}",
                    "X-Client-Request-Id": client_request_id,
                    "Connection": "close",
                },
            )
        response.raise_for_status()
        response_payload = response.json()
        usage = response_payload.get("usage")
        completion_details = {}
        if isinstance(usage, dict):
            raw_completion_details = usage.get("completion_tokens_details")
            if isinstance(raw_completion_details, dict):
                completion_details = raw_completion_details
        logger.info(
            "[chatbot][issue-country-perspective][%s] llm_http_done status=%s elapsed_ms=%.1f model=%s effort=%s total_tokens=%s reasoning_tokens=%s",
            trace_id or "-",
            response.status_code,
            (time.perf_counter() - started_at) * 1000,
            settings.openai_issue_country_perspective_model,
            settings.openai_issue_country_perspective_reasoning_effort,
            usage.get("total_tokens") if isinstance(usage, dict) else "-",
            completion_details.get("reasoning_tokens", "-"),
        )
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise IssueCountryPerspectiveServiceError(
            f"LLM HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise IssueCountryPerspectiveServiceError("LLM read timeout.") from exc
    except httpx.RequestError as exc:
        raise IssueCountryPerspectiveServiceError(
            f"LLM connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise IssueCountryPerspectiveServiceError("LLM returned malformed JSON payload.") from exc

    answer_text = _cleanup_answer_text(_extract_message_content(response_payload))
    if not answer_text:
        raise IssueCountryPerspectiveServiceError("LLM response content is empty.")
    return answer_text


def _build_messages(
    request_payload: IssueCountryPerspectiveRequest,
    search_results: list[IssueCountryPerspectiveAnswerSource],
) -> list[dict[str, str]]:
    system_prompt = """
You answer Korean chatbot questions about how a specific country views or is reacting to a news issue.

Rules:
- Answer in Korean using natural 존댓말.
- Use only the provided issue context and Brave Search result snippets. Do not invent facts, numbers, reactions, or official positions.
- The search results have already been filtered for target-country signals, but if they still do not support a target-country reaction, say that briefly instead of filling space.
- Focus on the requested target country, not every related country.
- Mention source names naturally when useful, but do not create markdown footnotes.
- Keep the answer to 1 to 3 short paragraphs.
- Do not output JSON or markdown tables.
""".strip()
    user_prompt = json.dumps(
        {
            "issue": {
                "title": request_payload.issueTitle,
                "summary": _limit_text(request_payload.issueSummary, 900),
                "background": _limit_text(request_payload.issueBackground, 900),
                "feedCountryCode": request_payload.countryCode,
            },
            "targetCountry": request_payload.targetCountry.model_dump(),
            "userQuestion": request_payload.question,
            "storedIssueSources": [
                source.model_dump()
                for source in request_payload.sources[:5]
                if source.title or source.url
            ],
            "searchResults": [
                source.model_dump()
                for source in search_results[: settings.issue_country_perspective_max_results]
            ],
        },
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _build_search_queries(
    request_payload: IssueCountryPerspectiveRequest,
    trace_id: str | None = None,
) -> list[str]:
    try:
        llm_queries = _generate_search_queries_with_llm(request_payload, trace_id=trace_id)
        if llm_queries:
            return llm_queries
    except IssueCountryPerspectiveServiceError as exc:
        logger.warning(
            "[chatbot][issue-country-perspective][%s] query_generation_failed detail=%s",
            trace_id or "-",
            str(exc),
        )

    return _build_fallback_search_queries(request_payload)


def _build_fallback_search_queries(
    request_payload: IssueCountryPerspectiveRequest,
) -> list[str]:
    title = _cleanup_query_text(request_payload.issueTitle)
    summary_keywords = _extract_keywords(request_payload.issueSummary)
    source_keywords = _extract_keywords(
        " ".join(source.title or "" for source in request_payload.sources[:5])
    )
    target_name = request_payload.targetCountry.name
    queries = [
        _join_query_parts(title, target_name, "news"),
        _join_query_parts(title, target_name, "reaction perspective"),
        _join_query_parts(summary_keywords, target_name, "news analysis"),
        _join_query_parts(source_keywords, target_name, "news"),
        title,
    ]
    return _dedupe_queries(queries)


def _generate_search_queries_with_llm(
    request_payload: IssueCountryPerspectiveRequest,
    trace_id: str | None = None,
) -> list[str]:
    if settings.llm_provider.lower() == "stub":
        return []
    if not settings.gms_key.strip():
        return []

    payload = {
        "model": settings.openai_issue_country_perspective_model,
        "reasoning_effort": settings.openai_issue_country_perspective_reasoning_effort,
        "max_completion_tokens": 420,
        "messages": _build_query_generation_messages(request_payload),
        "response_format": {
            "type": "json_schema",
            "json_schema": _query_generation_response_schema(),
        },
    }
    client_request_id = trace_id or str(uuid4())
    started_at = time.perf_counter()
    try:
        with httpx.Client(
            timeout=min(settings.openai_issue_country_perspective_timeout_seconds, 12),
            follow_redirects=True,
        ) as client:
            response = client.post(
                settings.gms_chat_completions_url,
                json=payload,
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {settings.gms_key}",
                    "X-Client-Request-Id": client_request_id,
                    "Connection": "close",
                },
            )
        response.raise_for_status()
        response_payload = response.json()
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise IssueCountryPerspectiveServiceError(
            f"Query generation LLM HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise IssueCountryPerspectiveServiceError("Query generation LLM read timeout.") from exc
    except httpx.RequestError as exc:
        raise IssueCountryPerspectiveServiceError(
            f"Query generation LLM connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise IssueCountryPerspectiveServiceError(
            "Query generation LLM returned malformed JSON payload."
        ) from exc

    content = _extract_message_content(response_payload)
    try:
        parsed = json.loads(content)
    except json.JSONDecodeError as exc:
        raise IssueCountryPerspectiveServiceError(
            "Query generation LLM returned non-JSON content."
        ) from exc

    raw_queries = parsed.get("queries") if isinstance(parsed, dict) else None
    if not isinstance(raw_queries, list):
        return []

    queries = _dedupe_queries(
        [str(query)[:380] for query in raw_queries if isinstance(query, str)]
    )[:5]
    logger.info(
        "[chatbot][issue-country-perspective][%s] query_generation_done elapsed_ms=%.1f queries=%s",
        trace_id or "-",
        (time.perf_counter() - started_at) * 1000,
        queries,
    )
    return queries


def _build_query_generation_messages(
    request_payload: IssueCountryPerspectiveRequest,
) -> list[dict[str, str]]:
    system_prompt = """
You generate Brave Search queries for finding how a target country may view, report, or be affected by a news issue.

Rules:
- Return JSON only.
- Create 3 to 5 search queries.
- Do not just append "reaction" to the Korean title.
- Translate or rewrite the issue into search-friendly terms when helpful.
- Include both direct-reaction queries and indirect mechanism queries.
- Use the target country's language or English when useful.
- Do not invent concrete facts, numbers, locations, people, or policies that are not supported by the provided context.
- Prefer broad, high-recall queries over over-specific queries.
""".strip()
    user_prompt = json.dumps(
        {
            "issue": {
                "title": request_payload.issueTitle,
                "summary": _limit_text(request_payload.issueSummary, 900),
                "background": _limit_text(request_payload.issueBackground, 900),
                "feedCountryCode": request_payload.countryCode,
            },
            "targetCountry": request_payload.targetCountry.model_dump(),
            "userQuestion": request_payload.question,
            "storedIssueSourceTitles": [
                source.title
                for source in request_payload.sources[:6]
                if source.title
            ],
        },
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _query_generation_response_schema() -> dict[str, object]:
    return {
        "name": "issue_country_perspective_search_queries",
        "strict": True,
        "schema": {
            "type": "object",
            "additionalProperties": False,
            "properties": {
                "queries": {
                    "type": "array",
                    "minItems": 3,
                    "maxItems": 5,
                    "items": {
                        "type": "string",
                        "minLength": 3,
                        "maxLength": 380,
                    },
                }
            },
            "required": ["queries"],
        },
    }


def _search_locale_for_country(country: IssuePerspectiveCountry) -> dict[str, str]:
    mapping = {
        "KOR": {"country": "KR", "search_lang": "ko"},
        "USA": {"country": "US", "search_lang": "en"},
        "JPN": {"country": "JP", "search_lang": "ja"},
        "CHN": {"country": "CN", "search_lang": "zh-hans"},
        "TWN": {"country": "TW", "search_lang": "zh-hant"},
        "RUS": {"country": "RU", "search_lang": "ru"},
        "IRN": {"country": "IR", "search_lang": "fa"},
        "ISR": {"country": "IL", "search_lang": "he"},
        "SAU": {"country": "SA", "search_lang": "ar"},
        "NLD": {"country": "NL", "search_lang": "nl"},
        "DEU": {"country": "DE", "search_lang": "de"},
        "FRA": {"country": "FR", "search_lang": "fr"},
        "GBR": {"country": "GB", "search_lang": "en"},
        "IND": {"country": "IN", "search_lang": "en"},
        "VNM": {"country": "VN", "search_lang": "vi"},
    }
    return mapping.get(country.code.upper(), {"country": "US", "search_lang": "en"})


def _join_query_parts(*parts: str | None) -> str:
    return " ".join(part for part in parts if part).strip()[:380]


def _dedupe_queries(queries: list[str]) -> list[str]:
    seen: set[str] = set()
    deduped: list[str] = []
    for query in queries:
        normalized = _normalize_space(query)
        if not normalized:
            continue
        key = normalized.lower()
        if key in seen:
            continue
        seen.add(key)
        deduped.append(normalized)
    return deduped


def _cleanup_query_text(value: str) -> str:
    return _normalize_space(re.sub(r"[\"'“”‘’]+", " ", value))


def _extract_keywords(value: str | None) -> str:
    if not value:
        return ""
    normalized = re.sub(r"[^0-9A-Za-z가-힣\s]+", " ", value)
    tokens = [token for token in normalized.split() if len(token) >= 2]
    return " ".join(tokens[:10])


def _extract_message_content(response_payload: dict[str, object]) -> str:
    choices = response_payload.get("choices")
    if not isinstance(choices, list) or not choices:
        raise IssueCountryPerspectiveServiceError("LLM response does not contain choices.")
    first_choice = choices[0]
    if not isinstance(first_choice, dict):
        raise IssueCountryPerspectiveServiceError("LLM response choice is invalid.")
    message = first_choice.get("message")
    if not isinstance(message, dict):
        raise IssueCountryPerspectiveServiceError("LLM response message is invalid.")
    refusal = message.get("refusal")
    if isinstance(refusal, str) and refusal.strip():
        raise IssueCountryPerspectiveServiceError(f"LLM refusal: {refusal.strip()}")
    content = message.get("content")
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        collected_parts: list[str] = []
        for item in content:
            if isinstance(item, dict) and isinstance(item.get("text"), str):
                collected_parts.append(item["text"])
        if collected_parts:
            return "".join(collected_parts)
    raise IssueCountryPerspectiveServiceError("LLM response content is empty.")


def _normalize_age(value: object) -> str | None:
    if isinstance(value, str) and value.strip():
        return value.strip()
    return None


def _extract_source_name(url: str) -> str | None:
    match = re.match(r"^https?://(?:www\.)?([^/]+)", url)
    return match.group(1) if match else None


def _normalize_space(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip()


def _cleanup_text(value: str) -> str:
    without_tags = re.sub(r"<[^>]+>", " ", value)
    return _normalize_space(without_tags)


def _cleanup_answer_text(content: str) -> str:
    normalized = content.strip()
    if normalized.startswith("```"):
        normalized = normalized.strip("`")
        if normalized.lower().startswith("text"):
            normalized = normalized[4:]
    normalized = normalized.strip().strip('"').strip("'")
    return re.sub(r"\n{3,}", "\n\n", normalized)


def _limit_text(value: str | None, max_length: int) -> str | None:
    if not value:
        return None
    normalized = _normalize_space(value)
    if len(normalized) <= max_length:
        return normalized
    return normalized[:max_length].rstrip() + "..."


def _build_speech_text(answer_text: str) -> str:
    compact = re.sub(r"\s+", " ", answer_text).strip()
    if len(compact) <= 220:
        return compact
    sentence_match = re.match(r"^(.{1,220}?[.!?。]|.{1,220}?다\.)", compact)
    if sentence_match:
        return sentence_match.group(1).strip()
    return compact[:220].rstrip() + "..."
