from __future__ import annotations

import json
import logging
import re
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from uuid import uuid4

import httpx
from pydantic import BaseModel, Field, field_validator, model_validator

from app.chatbot.issue_country_perspective_service import (
    IssuePerspectiveCountry,
    _search_aliases_for_country,
    _search_language_name_for_locale,
    _search_locale_for_country,
)
from app.core.config import settings


ISSUE_COUNTRY_IMPACT_PROMPT_VERSION = "issue-country-impact-v1"
ISSUE_COUNTRY_IMPACT_SOURCE = "llm-issue-country-impact-v1"
ISSUE_COUNTRY_IMPACT_SELECTION_PROMPT_VERSION = "issue-country-impact-selection-v1"
ISSUE_COUNTRY_IMPACT_SELECTION_SOURCE = "llm-issue-country-impact-selection-v1"
ISSUE_COUNTRY_IMPACT_VERIFIED_SELECTION_SOURCE = (
    "llm-brave-verified-issue-country-impact-selection-v1"
)
STUB_SOURCE = "stub-issue-country-impact-v1"
STUB_SELECTION_SOURCE = "stub-issue-country-impact-selection-v1"
MAX_DESCRIPTION_CHARS = 650
PROMPT_SUMMARY_MAX_CHARS = 900
PROMPT_BACKGROUND_MAX_CHARS = 900
PROMPT_ARTICLE_TITLE_MAX_CHARS = 180
PROMPT_COUNTRY_HINT_MAX_CHARS = 160
COUNTRY_IMPACT_BRAVE_RESULT_LIMIT = 5
COUNTRY_IMPACT_BRAVE_FRESHNESS = "py"
COUNTRY_IMPACT_BRAVE_QUERY_LIMIT = 4
COUNTRY_IMPACT_MIN_RESULTS = 1
WEAK_COUNTRY_IMPACT_SIGNAL_PATTERN = re.compile(
    r"(직접.{0,18}(제한|낮|없|부족)|"
    r"강한\s*견해.{0,12}내놓지|"
    r"구체적.{0,18}(입장|반응|연결).{0,18}(없|않|제한|확인되지)|"
    r"간접\s*(효과|변수|신호|영향)|"
    r"가능성.{0,18}약|"
    r"즉시\s*반영되기보다|"
    r"직접\s*연결보다|"
    r"추측|추정|불확실)"
)
COUNTRY_IMPACT_TERM_STOP_WORDS = {
    "뉴스",
    "기사",
    "관련",
    "이슈",
    "현황",
    "분석",
    "후보",
    "설전",
    "에서",
    "으로",
    "하다",
    "대한",
    "the",
    "and",
    "for",
    "with",
    "news",
    "issue",
    "analysis",
}

logger = logging.getLogger("ai_service.personalization.country_impact")


class IssueCountryImpactCountry(BaseModel):
    code: str
    name: str

    @field_validator("code", "name", mode="before")
    @classmethod
    def normalize_text(cls, value: str | None) -> str:
        normalized = str(value or "").strip()
        if not normalized:
            raise ValueError("country code and name are required.")
        return normalized


class IssueCountryImpactArticle(BaseModel):
    id: str | None = None
    title: str
    source_name: str | None = None
    published_at: str | None = None

    @field_validator("id", "title", "source_name", "published_at", mode="before")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = str(value).strip()
        return normalized or None

    @model_validator(mode="after")
    def validate_article(self) -> "IssueCountryImpactArticle":
        if not self.title:
            raise ValueError("article title is required.")
        return self


class IssueCountryImpactRequest(BaseModel):
    issue_title: str
    country: IssueCountryImpactCountry
    role: str = "MENTIONED"
    evidence_type: str = "EXPLICIT"
    articles: list[IssueCountryImpactArticle] = Field(default_factory=list)

    @field_validator("issue_title", "role", "evidence_type", mode="before")
    @classmethod
    def normalize_text(cls, value: str | None) -> str:
        normalized = str(value or "").strip()
        if not normalized:
            raise ValueError("issue_title, role and evidence_type are required.")
        return normalized


class IssueCountryImpactResponse(BaseModel):
    description: str
    prompt_version: str = ISSUE_COUNTRY_IMPACT_PROMPT_VERSION
    model: str
    source: str = ISSUE_COUNTRY_IMPACT_SOURCE
    warnings: list[str] = Field(default_factory=list)


class IssueCountryImpactSelectionCountry(BaseModel):
    code: str
    name: str
    hint: str | None = None

    @field_validator("code", "name", "hint", mode="before")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = str(value).strip()
        return normalized or None

    @model_validator(mode="after")
    def validate_country(self) -> "IssueCountryImpactSelectionCountry":
        if not self.code or not self.name:
            raise ValueError("country code and name are required.")
        self.code = self.code.upper()
        return self


class IssueCountryImpactSelectionArticle(BaseModel):
    id: str | None = None
    title: str
    source_name: str | None = None
    published_at: str | None = None

    @field_validator("id", "title", "source_name", "published_at", mode="before")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = str(value).strip()
        return normalized or None

    @model_validator(mode="after")
    def validate_article(self) -> "IssueCountryImpactSelectionArticle":
        if not self.title:
            raise ValueError("article title is required.")
        return self


class IssueCountryImpactSelectionRequest(BaseModel):
    issue_title: str
    summary: str | None = None
    background: str | None = None
    representative_country: IssueCountryImpactSelectionCountry | None = None
    articles: list[IssueCountryImpactSelectionArticle] = Field(default_factory=list)
    candidate_countries: list[IssueCountryImpactSelectionCountry] = Field(
        default_factory=list
    )

    @field_validator("issue_title", "summary", "background", mode="before")
    @classmethod
    def normalize_text(cls, value: str | None) -> str:
        normalized = str(value or "").strip()
        return normalized

    @model_validator(mode="after")
    def validate_request(self) -> "IssueCountryImpactSelectionRequest":
        if not self.issue_title:
            raise ValueError("issue_title is required.")
        if not self.candidate_countries:
            raise ValueError("candidate_countries is required.")
        return self


class IssueCountryImpactSelectionItem(BaseModel):
    country_code: str
    country_name: str | None = None
    role: str = "AFFECTED"
    score: float = 50
    evidence_type: str = "INFERRED"
    description: str
    supporting_article_ids: list[str] = Field(default_factory=list)
    evidence_article_count: int = 0
    source_count: int = 0


class IssueCountryImpactSearchSource(BaseModel):
    title: str
    url: str | None = None
    source_name: str | None = None
    published_at: str | None = None
    description: str | None = None


class IssueCountryImpactSelectionCandidate(BaseModel):
    country_code: str
    country_name: str | None = None
    candidate_reason: str | None = None
    role: str = "AFFECTED"
    score: float = 50
    evidence_type: str = "INFERRED"
    supporting_article_ids: list[str] = Field(default_factory=list)
    search_query: str | None = None
    search_sources: list[IssueCountryImpactSearchSource] = Field(default_factory=list)
    relation_summary: str | None = None


class IssueCountryImpactSelectionResponse(BaseModel):
    countries: list[IssueCountryImpactSelectionItem] = Field(default_factory=list)
    prompt_version: str = ISSUE_COUNTRY_IMPACT_SELECTION_PROMPT_VERSION
    model: str
    source: str = ISSUE_COUNTRY_IMPACT_SELECTION_SOURCE
    warnings: list[str] = Field(default_factory=list)


class IssueCountryImpactServiceError(RuntimeError):
    """Raised when country impact generation cannot return valid text."""


def generate_issue_country_impact(
    request_payload: IssueCountryImpactRequest,
    trace_id: str | None = None,
) -> IssueCountryImpactResponse:
    started_at = time.perf_counter()
    if settings.llm_provider.lower() == "stub":
        result = _generate_stub_response(request_payload)
        logger.info(
            "[issue-country-impact][%s] stub_done country=%s total_ms=%.1f",
            trace_id or "-",
            request_payload.country.code,
            (time.perf_counter() - started_at) * 1000,
        )
        return result

    if not settings.gms_key.strip():
        raise IssueCountryImpactServiceError("GMS_KEY is not configured.")

    response_payload = _request_chat_completion(request_payload, trace_id=trace_id)
    content = _extract_message_content(response_payload)

    try:
        parsed = json.loads(_cleanup_json_text(content))
        description = _cleanup_description(parsed.get("description", ""))
    except (json.JSONDecodeError, AttributeError) as exc:
        raise IssueCountryImpactServiceError("Invalid LLM JSON response.") from exc

    if not description:
        raise IssueCountryImpactServiceError("LLM response description is empty.")

    warnings = _inspect_description(description)
    result = IssueCountryImpactResponse(
        description=_limit_text(description, MAX_DESCRIPTION_CHARS),
        model=settings.openai_country_impact_model,
        warnings=warnings,
    )
    logger.info(
        "[issue-country-impact][%s] llm_done country=%s total_ms=%.1f length=%s warnings=%s",
        trace_id or "-",
        request_payload.country.code,
        (time.perf_counter() - started_at) * 1000,
        len(result.description),
        ",".join(warnings) or "-",
    )
    return result


def generate_issue_country_impact_selection(
    request_payload: IssueCountryImpactSelectionRequest,
    trace_id: str | None = None,
) -> IssueCountryImpactSelectionResponse:
    started_at = time.perf_counter()
    if settings.llm_provider.lower() == "stub":
        result = _generate_stub_selection_response(request_payload)
        logger.info(
            "[issue-country-impact-selection][%s] stub_done countries=%s total_ms=%.1f",
            trace_id or "-",
            len(result.countries),
            (time.perf_counter() - started_at) * 1000,
        )
        return result

    if not settings.gms_key.strip():
        raise IssueCountryImpactServiceError("GMS_KEY is not configured.")

    response_payload = _request_selection_chat_completion(
        request_payload,
        trace_id=trace_id,
    )
    content = _extract_message_content(response_payload)

    try:
        parsed = json.loads(_cleanup_json_text(content))
    except json.JSONDecodeError as exc:
        logger.warning(
            "[issue-country-impact-selection][%s] selection_json_invalid preview=%s",
            trace_id or "-",
            _json_error_preview(content),
        )
        return IssueCountryImpactSelectionResponse(
            countries=[],
            model=settings.openai_country_impact_selection_model,
            source=ISSUE_COUNTRY_IMPACT_VERIFIED_SELECTION_SOURCE,
            warnings=["invalid_selection_json"],
        )

    candidates, warnings = _normalize_selection_candidates(parsed, request_payload)
    countries, description_warnings = _generate_country_impact_items_parallel(
        request_payload,
        candidates,
        trace_id=trace_id,
    )
    warnings.extend(description_warnings)
    result = IssueCountryImpactSelectionResponse(
        countries=countries,
        model=settings.openai_country_impact_selection_model,
        source=ISSUE_COUNTRY_IMPACT_VERIFIED_SELECTION_SOURCE,
        warnings=warnings,
    )
    logger.info(
        "[issue-country-impact-selection][%s] llm_done countries=%s total_ms=%.1f warnings=%s",
        trace_id or "-",
        len(result.countries),
        (time.perf_counter() - started_at) * 1000,
        ",".join(warnings) or "-",
    )
    return result


def _generate_stub_response(
    request_payload: IssueCountryImpactRequest,
) -> IssueCountryImpactResponse:
    country_name = request_payload.country.name
    issue_title = request_payload.issue_title
    if request_payload.articles:
        article_hint = request_payload.articles[0].title
        description = (
            f"{country_name}은(는) 이 이슈에서 기사에 등장한 맥락이 핵심입니다. "
            f"'{article_hint}' 흐름을 보면, 이 사안은 해당 국가의 정책 반응이나 시장 인식에 "
            f"작지만 확인 가능한 영향을 줄 수 있습니다."
        )
    else:
        description = (
            f"{country_name}에 대한 영향은 아직 직접 근거가 강하지 않습니다. "
            f"다만 '{issue_title}'의 전개가 확산되면 관련 산업이나 정책 논의에서 간접적으로 언급될 수 있습니다."
        )
    return IssueCountryImpactResponse(
        description=_limit_text(description, MAX_DESCRIPTION_CHARS),
        model="stub",
        source=STUB_SOURCE,
        warnings=["stub_provider"],
    )


def _generate_stub_selection_response(
    request_payload: IssueCountryImpactSelectionRequest,
) -> IssueCountryImpactSelectionResponse:
    subject = f"{request_payload.issue_title} {request_payload.summary or ''}".lower()
    candidate_by_code = {
        country.code: country for country in request_payload.candidate_countries
    }
    selected_codes: list[str] = []
    if any(keyword in subject for keyword in ["삼성", "반도체", "chip", "ai"]):
        selected_codes = ["USA", "TWN", "JPN", "CHN", "NLD", "VNM"]
    elif any(keyword in subject for keyword in ["원유", "opec", "호르무즈", "energy"]):
        selected_codes = ["SAU", "IRN", "USA", "CHN"]
    elif any(keyword in subject for keyword in ["북한", "미사일", "핵"]):
        selected_codes = ["PRK", "KOR", "JPN", "USA", "CHN"]

    countries: list[IssueCountryImpactSelectionItem] = []
    for index, code in enumerate(selected_codes):
        candidate = candidate_by_code.get(code)
        if candidate is None:
            continue
        countries.append(
            IssueCountryImpactSelectionItem(
                country_code=candidate.code,
                country_name=candidate.name,
                role="PRIMARY" if index == 0 else "AFFECTED",
                score=max(42, 78 - (index * 5)),
                evidence_type="INFERRED",
                description=(
                    f"{candidate.name}은(는) 이 이슈가 실제 산업·공급망 흐름으로 번질 때 "
                    "영향을 받을 수 있는 국가입니다. 다만 저장된 기사만으로 직접 효과가 "
                    "확정되지는 않아, 영향 경로가 약하면 약하다고 봐야 합니다."
                ),
                supporting_article_ids=[],
            )
        )

    return IssueCountryImpactSelectionResponse(
        countries=countries,
        model="stub",
        source=STUB_SELECTION_SOURCE,
        warnings=["stub_provider"],
    )


def _request_chat_completion(
    request_payload: IssueCountryImpactRequest,
    trace_id: str | None = None,
) -> dict[str, object]:
    payload = {
        "model": settings.openai_country_impact_model,
        "reasoning_effort": settings.openai_country_impact_reasoning_effort,
        "max_completion_tokens": settings.openai_country_impact_max_completion_tokens,
        "messages": _build_messages(request_payload),
        "response_format": {
            "type": "json_schema",
            "json_schema": _country_impact_response_schema(),
        },
    }
    client_request_id = trace_id or str(uuid4())
    started_at = time.perf_counter()
    try:
        with httpx.Client(
            timeout=settings.openai_country_impact_timeout_seconds,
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
        logger.info(
            "[issue-country-impact][%s] llm_http_done status=%s elapsed_ms=%.1f model=%s effort=%s total_tokens=%s reasoning_tokens=%s",
            trace_id or "-",
            response.status_code,
            (time.perf_counter() - started_at) * 1000,
            settings.openai_country_impact_model,
            settings.openai_country_impact_reasoning_effort,
            usage.get("total_tokens") if isinstance(usage, dict) else "-",
            _reasoning_tokens(usage),
        )
        return response_payload
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise IssueCountryImpactServiceError(
            f"LLM HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise IssueCountryImpactServiceError("LLM read timeout.") from exc
    except httpx.RequestError as exc:
        raise IssueCountryImpactServiceError(
            f"LLM connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise IssueCountryImpactServiceError("LLM returned malformed JSON payload.") from exc


def _request_selection_chat_completion(
    request_payload: IssueCountryImpactSelectionRequest,
    trace_id: str | None = None,
) -> dict[str, object]:
    payload = {
        "model": settings.openai_country_impact_selection_model,
        "reasoning_effort": settings.openai_country_impact_selection_reasoning_effort,
        "max_completion_tokens": settings.openai_country_impact_selection_max_completion_tokens,
        "messages": _build_selection_messages(request_payload),
        "response_format": {
            "type": "json_schema",
            "json_schema": _country_impact_selection_response_schema(),
        },
    }
    client_request_id = trace_id or str(uuid4())
    started_at = time.perf_counter()
    try:
        with httpx.Client(
            timeout=settings.openai_country_impact_selection_timeout_seconds,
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
        logger.info(
            "[issue-country-impact-selection][%s] llm_http_done status=%s elapsed_ms=%.1f model=%s effort=%s total_tokens=%s reasoning_tokens=%s",
            trace_id or "-",
            response.status_code,
            (time.perf_counter() - started_at) * 1000,
            settings.openai_country_impact_selection_model,
            settings.openai_country_impact_selection_reasoning_effort,
            usage.get("total_tokens") if isinstance(usage, dict) else "-",
            _reasoning_tokens(usage),
        )
        return response_payload
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise IssueCountryImpactServiceError(
            f"LLM HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise IssueCountryImpactServiceError("LLM read timeout.") from exc
    except httpx.RequestError as exc:
        raise IssueCountryImpactServiceError(
            f"LLM connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise IssueCountryImpactServiceError("LLM returned malformed JSON payload.") from exc


def _request_country_description_chat_completion(
    request_payload: IssueCountryImpactSelectionRequest,
    candidate: IssueCountryImpactSelectionCandidate,
    trace_id: str | None = None,
) -> dict[str, object]:
    payload = {
        "model": settings.openai_country_impact_model,
        "reasoning_effort": settings.openai_country_impact_reasoning_effort,
        "max_completion_tokens": settings.openai_country_impact_max_completion_tokens,
        "messages": _build_country_description_messages(request_payload, candidate),
        "response_format": {
            "type": "json_schema",
            "json_schema": _country_impact_response_schema(),
        },
    }
    client_request_id = trace_id or str(uuid4())
    started_at = time.perf_counter()
    try:
        with httpx.Client(
            timeout=settings.openai_country_impact_timeout_seconds,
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
        logger.info(
            "[issue-country-impact-selection][%s] country_description_http_done country=%s status=%s elapsed_ms=%.1f model=%s effort=%s total_tokens=%s reasoning_tokens=%s",
            trace_id or "-",
            candidate.country_code,
            response.status_code,
            (time.perf_counter() - started_at) * 1000,
            settings.openai_country_impact_model,
            settings.openai_country_impact_reasoning_effort,
            usage.get("total_tokens") if isinstance(usage, dict) else "-",
            _reasoning_tokens(usage),
        )
        return response_payload
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise IssueCountryImpactServiceError(
            f"LLM HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise IssueCountryImpactServiceError("LLM read timeout.") from exc
    except httpx.RequestError as exc:
        raise IssueCountryImpactServiceError(
            f"LLM connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise IssueCountryImpactServiceError("LLM returned malformed JSON payload.") from exc


def _generate_country_impact_items_parallel(
    request_payload: IssueCountryImpactSelectionRequest,
    candidates: list[IssueCountryImpactSelectionCandidate],
    trace_id: str | None = None,
) -> tuple[list[IssueCountryImpactSelectionItem], list[str]]:
    if not candidates:
        return [], []

    max_workers = max(1, min(settings.openai_country_impact_parallelism, len(candidates)))
    items: list[IssueCountryImpactSelectionItem | None] = [None] * len(candidates)
    warnings: list[str] = []

    def generate_one(
        index: int,
        candidate: IssueCountryImpactSelectionCandidate,
    ) -> tuple[int, IssueCountryImpactSelectionItem | None, list[str]]:
        verified_candidate, verify_warnings = _verify_candidate_with_brave(
            request_payload, candidate, trace_id=trace_id
        )
        if verified_candidate is None:
            return index, None, verify_warnings

        try:
            response_payload = _request_country_description_chat_completion(
                request_payload,
                verified_candidate,
                trace_id=trace_id,
            )
            content = _extract_message_content(response_payload)
            parsed = json.loads(_cleanup_json_text(content))
            description = _cleanup_description(parsed.get("description", ""))
        except IssueCountryImpactServiceError:
            raise
        except (json.JSONDecodeError, AttributeError):
            description = _fallback_verified_country_description(verified_candidate)

        if not description:
            description = _fallback_verified_country_description(verified_candidate)

        if _is_weak_country_impact_signal(description):
            return index, None, [*verify_warnings, f"weak_display_signal_{candidate.country_code}"]

        source_count = len(
            {
                source.source_name or source.url or source.title
                for source in verified_candidate.search_sources
            }
        )

        return index, IssueCountryImpactSelectionItem(
            country_code=verified_candidate.country_code,
            country_name=verified_candidate.country_name,
            role=verified_candidate.role,
            score=verified_candidate.score,
            evidence_type=(
                verified_candidate.evidence_type
                if verified_candidate.evidence_type == "EXPLICIT"
                else "MIXED"
            ),
            description=_limit_text(description, MAX_DESCRIPTION_CHARS),
            supporting_article_ids=verified_candidate.supporting_article_ids[:5],
            evidence_article_count=len(verified_candidate.search_sources),
            source_count=source_count,
        ), verify_warnings

    with ThreadPoolExecutor(max_workers=max_workers) as executor:
        futures = {
            executor.submit(generate_one, index, candidate): candidate
            for index, candidate in enumerate(candidates)
        }
        for future in as_completed(futures):
            candidate = futures[future]
            try:
                index, item, item_warnings = future.result()
                warnings.extend(item_warnings)
                if item is None:
                    continue
                items[index] = item
                warnings.extend(_inspect_description(item.description))
            except IssueCountryImpactServiceError as exc:
                warnings.append(f"description_failed_{candidate.country_code}")
                logger.warning(
                    "[issue-country-impact-selection][%s] country_description_failed country=%s detail=%s",
                    trace_id or "-",
                    candidate.country_code,
                    exc,
                )

    return [item for item in items if item is not None], sorted(set(warnings))


def _verify_candidate_with_brave(
    request_payload: IssueCountryImpactSelectionRequest,
    candidate: IssueCountryImpactSelectionCandidate,
    trace_id: str | None = None,
) -> tuple[IssueCountryImpactSelectionCandidate | None, list[str]]:
    if not settings.brave_search_api_key.strip():
        return None, ["brave_search_unconfigured"]
    if not settings.gms_key.strip():
        return None, ["relevance_judge_unconfigured"]

    warnings: list[str] = []
    for query in _build_country_impact_search_queries(request_payload, candidate):
        try:
            results = _search_brave_for_country_impact(query, candidate, trace_id)
        except IssueCountryImpactServiceError as exc:
            warnings.append(f"brave_search_failed_{candidate.country_code}")
            logger.warning(
                "[issue-country-impact-selection][%s] brave_search_failed country=%s query=%s detail=%s",
                trace_id or "-",
                candidate.country_code,
                query,
                exc,
            )
            continue

        coarse_results = _filter_country_impact_search_results(
            request_payload,
            candidate,
            results,
        )
        if len(coarse_results) < COUNTRY_IMPACT_MIN_RESULTS:
            continue

        try:
            verified_sources, relation_summary = _judge_country_impact_relevance(
                request_payload,
                candidate,
                query,
                coarse_results,
                trace_id=trace_id,
            )
        except IssueCountryImpactServiceError as exc:
            warnings.append(f"relevance_judge_failed_{candidate.country_code}")
            logger.warning(
                "[issue-country-impact-selection][%s] relevance_judge_failed country=%s query=%s detail=%s",
                trace_id or "-",
                candidate.country_code,
                query,
                exc,
            )
            continue
        if len(verified_sources) >= COUNTRY_IMPACT_MIN_RESULTS:
            return candidate.model_copy(
                update={
                    "search_query": query,
                    "search_sources": verified_sources[:COUNTRY_IMPACT_BRAVE_RESULT_LIMIT],
                    "relation_summary": relation_summary,
                }
            ), warnings

    warnings.append(f"brave_unverified_{candidate.country_code}")
    return None, warnings


def _search_brave_for_country_impact(
    query: str,
    candidate: IssueCountryImpactSelectionCandidate,
    trace_id: str | None = None,
) -> list[IssueCountryImpactSearchSource]:
    locale = _impact_search_locale(candidate)
    search_params = {
        "q": query,
        "count": COUNTRY_IMPACT_BRAVE_RESULT_LIMIT,
        "freshness": COUNTRY_IMPACT_BRAVE_FRESHNESS,
        "safesearch": "moderate",
        "text_decorations": "false",
    }
    if locale.get("search_lang"):
        search_params["search_lang"] = locale["search_lang"]
    if locale.get("country"):
        search_params["country"] = locale["country"]

    started_at = time.perf_counter()
    try:
        with httpx.Client(
            timeout=settings.brave_search_timeout_seconds,
            follow_redirects=True,
        ) as client:
            response = client.get(
                settings.brave_search_url,
                params=search_params,
                headers={
                    "Accept": "application/json",
                    "X-Subscription-Token": settings.brave_search_api_key,
                },
            )
        response.raise_for_status()
        payload = response.json()
    except httpx.HTTPStatusError as exc:
        detail = exc.response.text[:300] if exc.response is not None else str(exc)
        raise IssueCountryImpactServiceError(
            f"Brave Search HTTP error: {exc.response.status_code} {detail}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise IssueCountryImpactServiceError("Brave Search read timeout.") from exc
    except httpx.RequestError as exc:
        raise IssueCountryImpactServiceError(
            f"Brave Search connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise IssueCountryImpactServiceError(
            "Brave Search returned malformed JSON payload."
        ) from exc

    raw_results = payload.get("web", {}).get("results", [])
    if not isinstance(raw_results, list):
        raw_results = []

    results: list[IssueCountryImpactSearchSource] = []
    seen_urls: set[str] = set()
    for item in raw_results:
        if not isinstance(item, dict):
            continue
        title = _cleanup_description(str(item.get("title") or ""))
        url = str(item.get("url") or "").strip() or None
        if not title or not url or url in seen_urls:
            continue
        seen_urls.add(url)
        results.append(
            IssueCountryImpactSearchSource(
                title=title,
                url=url,
                source_name=_extract_source_name(url),
                published_at=_normalize_age(item.get("age")),
                description=_cleanup_description(str(item.get("description") or ""))
                or None,
            )
        )

    logger.info(
        "[issue-country-impact-selection][%s] brave_search_done country=%s elapsed_ms=%.1f query=%s raw_results=%s",
        trace_id or "-",
        candidate.country_code,
        (time.perf_counter() - started_at) * 1000,
        query,
        len(results),
    )
    return results


def _filter_country_impact_search_results(
    request_payload: IssueCountryImpactSelectionRequest,
    candidate: IssueCountryImpactSelectionCandidate,
    results: list[IssueCountryImpactSearchSource],
) -> list[IssueCountryImpactSearchSource]:
    aliases = _impact_country_aliases(candidate)
    country_signal_results: list[IssueCountryImpactSearchSource] = []
    fallback_results: list[IssueCountryImpactSearchSource] = []
    for result in results:
        haystack = " ".join(
            part
            for part in [
                result.title,
                result.description or "",
                result.source_name or "",
                result.url or "",
            ]
            if part
        ).lower()
        if _has_country_signal(haystack, aliases):
            country_signal_results.append(result)
        else:
            fallback_results.append(result)
    return country_signal_results or fallback_results


def _judge_country_impact_relevance(
    request_payload: IssueCountryImpactSelectionRequest,
    candidate: IssueCountryImpactSelectionCandidate,
    query: str,
    results: list[IssueCountryImpactSearchSource],
    trace_id: str | None = None,
) -> tuple[list[IssueCountryImpactSearchSource], str | None]:
    try:
        response_payload = _request_country_relevance_chat_completion(
            request_payload,
            candidate,
            query,
            results[:COUNTRY_IMPACT_BRAVE_RESULT_LIMIT],
            trace_id=trace_id,
        )
        content = _extract_message_content(response_payload)
        parsed = json.loads(_cleanup_json_text(content))
    except IssueCountryImpactServiceError:
        raise
    except (json.JSONDecodeError, AttributeError, TypeError) as exc:
        logger.warning(
            "[issue-country-impact-selection][%s] relevance_judge_invalid country=%s query=%s detail=%s",
            trace_id or "-",
            candidate.country_code,
            query,
            exc,
        )
        return [], None

    relation_summary = _cleanup_description(str(parsed.get("relation_summary") or ""))
    is_related = bool(parsed.get("is_related")) if isinstance(parsed, dict) else False
    is_displayable = (
        bool(parsed.get("is_displayable")) if isinstance(parsed, dict) else False
    )
    if (
        not is_related
        or not is_displayable
        or _is_weak_country_impact_signal(relation_summary)
    ):
        return [], relation_summary

    raw_indexes = parsed.get("related_source_indexes")
    if not isinstance(raw_indexes, list):
        return [], relation_summary

    verified: list[IssueCountryImpactSearchSource] = []
    for raw_index in raw_indexes:
        if not isinstance(raw_index, int):
            continue
        if 0 <= raw_index < len(results):
            verified.append(results[raw_index])

    return _dedupe_search_sources(verified), relation_summary


def _build_country_impact_search_queries(
    request_payload: IssueCountryImpactSelectionRequest,
    candidate: IssueCountryImpactSelectionCandidate,
) -> list[str]:
    try:
        llm_queries = _generate_country_impact_search_queries_with_llm(
            request_payload,
            candidate,
        )
        if llm_queries:
            return llm_queries
    except IssueCountryImpactServiceError as exc:
        logger.warning(
            "[issue-country-impact-selection] query_generation_failed country=%s detail=%s",
            candidate.country_code,
            exc,
        )

    return _build_fallback_country_impact_search_queries(request_payload, candidate)


def _build_fallback_country_impact_search_queries(
    request_payload: IssueCountryImpactSelectionRequest,
    candidate: IssueCountryImpactSelectionCandidate,
) -> list[str]:
    title = _cleanup_query_text(request_payload.issue_title)
    summary_keywords = _extract_keywords(request_payload.summary)
    background_keywords = _extract_keywords(request_payload.background)
    article_keywords = _extract_keywords(
        " ".join(article.title for article in request_payload.articles[:5])
    )
    country_name = candidate.country_name or candidate.country_code
    aliases = " ".join(_impact_country_aliases(candidate)[:3])
    queries = [
        _join_query_parts(title, aliases, "news"),
        _join_query_parts(title, country_name, "reaction impact"),
        _join_query_parts(summary_keywords, aliases, "news"),
        _join_query_parts(article_keywords or background_keywords, country_name, "news"),
    ]
    return _dedupe_queries(queries)[:COUNTRY_IMPACT_BRAVE_QUERY_LIMIT]


def _generate_country_impact_search_queries_with_llm(
    request_payload: IssueCountryImpactSelectionRequest,
    candidate: IssueCountryImpactSelectionCandidate,
) -> list[str]:
    if settings.llm_provider.lower() == "stub" or not settings.gms_key.strip():
        return []

    payload = {
        "model": settings.openai_country_impact_selection_model,
        "reasoning_effort": settings.openai_country_impact_selection_reasoning_effort,
        "max_completion_tokens": 420,
        "messages": _build_country_impact_query_generation_messages(
            request_payload,
            candidate,
        ),
        "response_format": {
            "type": "json_schema",
            "json_schema": _country_impact_query_generation_response_schema(),
        },
    }
    try:
        with httpx.Client(
            timeout=min(settings.openai_country_impact_selection_timeout_seconds, 12),
            follow_redirects=True,
        ) as client:
            response = client.post(
                settings.gms_chat_completions_url,
                json=payload,
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {settings.gms_key}",
                    "X-Client-Request-Id": str(uuid4()),
                    "Connection": "close",
                },
            )
        response.raise_for_status()
        response_payload = response.json()
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise IssueCountryImpactServiceError(
            f"Query generation LLM HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise IssueCountryImpactServiceError("Query generation LLM read timeout.") from exc
    except httpx.RequestError as exc:
        raise IssueCountryImpactServiceError(
            f"Query generation LLM connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise IssueCountryImpactServiceError(
            "Query generation LLM returned malformed JSON payload."
        ) from exc

    content = _extract_message_content(response_payload)
    try:
        parsed = json.loads(_cleanup_json_text(content))
    except json.JSONDecodeError as exc:
        raise IssueCountryImpactServiceError(
            "Query generation LLM returned non-JSON content."
        ) from exc

    raw_queries = parsed.get("queries") if isinstance(parsed, dict) else None
    if not isinstance(raw_queries, list):
        return []
    return _dedupe_queries(
        [str(query)[:380] for query in raw_queries if isinstance(query, str)]
    )[:COUNTRY_IMPACT_BRAVE_QUERY_LIMIT]


def _request_country_relevance_chat_completion(
    request_payload: IssueCountryImpactSelectionRequest,
    candidate: IssueCountryImpactSelectionCandidate,
    query: str,
    results: list[IssueCountryImpactSearchSource],
    trace_id: str | None = None,
) -> dict[str, object]:
    payload = {
        "model": settings.openai_country_impact_selection_model,
        "reasoning_effort": settings.openai_country_impact_selection_reasoning_effort,
        "max_completion_tokens": 520,
        "messages": _build_country_relevance_messages(
            request_payload,
            candidate,
            query,
            results,
        ),
        "response_format": {
            "type": "json_schema",
            "json_schema": _country_impact_relevance_response_schema(),
        },
    }
    client_request_id = trace_id or str(uuid4())
    started_at = time.perf_counter()
    try:
        with httpx.Client(
            timeout=min(settings.openai_country_impact_selection_timeout_seconds, 12),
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
        raise IssueCountryImpactServiceError(
            f"Relevance judge LLM HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise IssueCountryImpactServiceError("Relevance judge LLM read timeout.") from exc
    except httpx.RequestError as exc:
        raise IssueCountryImpactServiceError(
            f"Relevance judge LLM connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise IssueCountryImpactServiceError(
            "Relevance judge LLM returned malformed JSON payload."
        ) from exc

    logger.info(
        "[issue-country-impact-selection][%s] relevance_judge_done country=%s elapsed_ms=%.1f query=%s",
        trace_id or "-",
        candidate.country_code,
        (time.perf_counter() - started_at) * 1000,
        query,
    )
    return response_payload


def _impact_search_locale(
    candidate: IssueCountryImpactSelectionCandidate,
) -> dict[str, str | None]:
    country = IssuePerspectiveCountry(
        code=candidate.country_code,
        name=candidate.country_name or candidate.country_code,
    )
    return _search_locale_for_country(country)


def _impact_country_aliases(
    candidate: IssueCountryImpactSelectionCandidate,
) -> list[str]:
    country = IssuePerspectiveCountry(
        code=candidate.country_code,
        name=candidate.country_name or candidate.country_code,
    )
    return _search_aliases_for_country(country)


def _impact_issue_terms(
    request_payload: IssueCountryImpactSelectionRequest,
) -> list[str]:
    subject = " ".join(
        [
            request_payload.issue_title,
            request_payload.summary or "",
            request_payload.background or "",
            " ".join(article.title for article in request_payload.articles[:5]),
        ]
    )
    tokens = re.findall(r"[0-9A-Za-z가-힣一-龥ぁ-んァ-ン]+", subject.lower())
    terms: list[str] = []
    for token in tokens:
        if len(token) < 2 or token in COUNTRY_IMPACT_TERM_STOP_WORDS:
            continue
        if token.isdigit():
            continue
        terms.append(token)
    return _dedupe_queries(terms)[:18]


def _has_country_signal(haystack: str, aliases: list[str]) -> bool:
    for alias in aliases:
        normalized = alias.strip().lower()
        if not normalized:
            continue
        if re.fullmatch(r"[a-z]{2,3}", normalized):
            if re.search(rf"\b{re.escape(normalized)}\b", haystack):
                return True
            continue
        if normalized in haystack:
            return True
    return False


def _fallback_verified_country_description(
    candidate: IssueCountryImpactSelectionCandidate,
) -> str:
    country_name = candidate.country_name or candidate.country_code
    first_source = candidate.search_sources[0] if candidate.search_sources else None
    if not first_source:
        return ""
    return (
        f"{country_name} 관련 검색에서 '{first_source.title}' 보도가 확인되어 "
        "이 이슈와 연결할 수 있는 외부 근거가 있어요. 다만 검색 결과 요약만으로 "
        "영향 범위를 단정하기는 어려워 추가 확인이 필요해요."
    )


def _cleanup_query_text(value: str | None) -> str:
    return _cleanup_description(re.sub(r"[\"'“”‘’]+", " ", value or ""))


def _extract_keywords(value: str | None) -> str:
    if not value:
        return ""
    normalized = re.sub(r"[^0-9A-Za-z가-힣一-龥ぁ-んァ-ン\s]+", " ", value)
    tokens = [
        token
        for token in normalized.split()
        if len(token) >= 2 and token.lower() not in COUNTRY_IMPACT_TERM_STOP_WORDS
    ]
    return " ".join(tokens[:10])


def _join_query_parts(*parts: str | None) -> str:
    return " ".join(part.strip() for part in parts if part and part.strip())[:380]


def _dedupe_queries(queries: list[str]) -> list[str]:
    seen: set[str] = set()
    deduped: list[str] = []
    for query in queries:
        normalized = re.sub(r"\s+", " ", query).strip()
        if not normalized:
            continue
        key = normalized.lower()
        if key in seen:
            continue
        seen.add(key)
        deduped.append(normalized)
    return deduped


def _dedupe_search_sources(
    sources: list[IssueCountryImpactSearchSource],
) -> list[IssueCountryImpactSearchSource]:
    seen: set[str] = set()
    deduped: list[IssueCountryImpactSearchSource] = []
    for source in sources:
        key = (source.url or source.title).strip().lower()
        if not key or key in seen:
            continue
        seen.add(key)
        deduped.append(source)
    return deduped


def _extract_source_name(url: str) -> str | None:
    match = re.match(r"^https?://(?:www\.)?([^/]+)", url)
    return match.group(1) if match else None


def _normalize_age(value: object) -> str | None:
    if isinstance(value, str) and value.strip():
        return value.strip()
    return None


def _build_messages(
    request_payload: IssueCountryImpactRequest,
) -> list[dict[str, str]]:
    system_prompt = """
You write country-specific impact explanations for a Korean news issue UI.

Rules:
- Write in Korean.
- Explain the direct, practical impact of the issue on the target country.
- Do not mention classification logic, scores, evidence counts, or phrases like "관련 국가로 분류".
- Do not use generic templates such as "정책, 시장, 공급망, 외교 관계".
- If the impact path is weak or speculative, say it is weak and explain why.
- Use 2 to 4 natural sentences.
- Do not use Markdown headings, tables, source numbers, or JSON outside the required response.
- Return JSON only: {"description": "..."}.
""".strip()

    user_prompt = json.dumps(
        {
            "issue_title": request_payload.issue_title,
            "target_country": request_payload.country.model_dump(),
            "role": request_payload.role,
            "evidence_type": request_payload.evidence_type,
            "articles": [article.model_dump() for article in request_payload.articles],
            "prompt_version": ISSUE_COUNTRY_IMPACT_PROMPT_VERSION,
        },
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _build_selection_messages(
    request_payload: IssueCountryImpactSelectionRequest,
) -> list[dict[str, str]]:
    system_prompt = """
You identify countries that are worth verifying with Brave Search for one Korean news issue.

Rules:
- Use the stored issue summary, background, and stored summary articles as the grounding context.
- candidate_countries is only an allowed catalog of site-supported and Brave-searchable countries. It is not evidence, ranking, a hint list, or a prior.
- First infer concrete issue mechanisms from the issue title, summary, background, and article titles. Then choose only countries whose connection is specific enough to deserve search verification.
- You may use general domain knowledge about supply chains, markets, policy, diplomacy, security, and finance to form a hypothesis, but do not invent fresh facts or citations that are not in the input.
- Select only countries with a concrete possible impact path. Do not select a country merely because its name appears in an article.
- Do not select countries from generic phrases such as "global", "foreign", "policy", "market", or "supply chain" alone.
- If the possible connection is only broad sector similarity or a weak stereotype, omit the country.
- Return at most 6 countries. Returning an empty list is allowed.
- country_code must be one of candidate_countries.code.
- country_name should match candidate_countries.name.
- candidate_reason must briefly state why this country is worth Brave verification, using Korean.
- role must be one of PRIMARY, AFFECTED, MENTIONED.
- evidence_type must be one of EXPLICIT, INFERRED, MIXED.
- supporting_article_ids must contain only IDs from the input articles and only when that article directly supports the selected country's impact path.
- Do not use articles that only prove the base event happened as country connection evidence.
- If the country is selected from indirect domain knowledge and no input article specifically supports that country's impact path, set supporting_article_ids to [] and evidence_type to INFERRED.
- This is candidate generation only. Brave Search and another LLM judgment will decide whether the country is actually saved.
- Do not write final country impact descriptions here. Only select countries and compact metadata.
- Return JSON only in this exact shape: {"countries":[{"country_code":"USA","country_name":"미국","candidate_reason":"검색 검증할 이유","role":"AFFECTED","score":72,"evidence_type":"INFERRED","supporting_article_ids":["..."]}]}.
""".strip()

    user_prompt = json.dumps(
        {
            "issue_title": request_payload.issue_title,
            "summary": _prompt_text(request_payload.summary, PROMPT_SUMMARY_MAX_CHARS),
            "background": _prompt_text(
                request_payload.background,
                PROMPT_BACKGROUND_MAX_CHARS,
            ),
            "representative_country": (
                request_payload.representative_country.model_dump()
                if request_payload.representative_country
                else None
            ),
            "articles": [
                _article_prompt_dump(article) for article in request_payload.articles
            ],
            "candidate_countries": [
                _country_prompt_dump(country)
                for country in request_payload.candidate_countries
            ],
            "prompt_version": ISSUE_COUNTRY_IMPACT_SELECTION_PROMPT_VERSION,
        },
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _build_country_description_messages(
    request_payload: IssueCountryImpactSelectionRequest,
    candidate: IssueCountryImpactSelectionCandidate,
) -> list[dict[str, str]]:
    system_prompt = """
You write a country-specific impact explanation for a Korean news issue UI.

Rules:
- Write in Korean.
- Explain the direct, practical impact path of the issue on the target country.
- Use only the verified Brave Search result titles and snippets as country-connection evidence.
- You may use the stored issue summary only to understand the base issue, not to invent a country impact.
- Do not mention classification logic, scores, evidence counts, article counts, or phrases like "관련 국가로 분류".
- Do not use generic template phrases such as "정책, 시장, 공급망, 외교 관계".
- If the verified sources show only a weak or indirect signal, say it is weak and explain why.
- Use 2 to 4 natural sentences.
- Do not use Markdown headings, tables, source numbers, or JSON outside the required response.
- Return JSON only: {"description":"..."}.
""".strip()

    supporting_ids = set(candidate.supporting_article_ids)
    supporting_articles = [
        article for article in request_payload.articles if article.id in supporting_ids
    ]
    articles = supporting_articles or request_payload.articles[:4]
    user_prompt = json.dumps(
        {
            "issue_title": request_payload.issue_title,
            "summary": _prompt_text(request_payload.summary, PROMPT_SUMMARY_MAX_CHARS),
            "background": _prompt_text(
                request_payload.background,
                PROMPT_BACKGROUND_MAX_CHARS,
            ),
            "representative_country": (
                request_payload.representative_country.model_dump()
                if request_payload.representative_country
                else None
            ),
            "target_country": {
                "code": candidate.country_code,
                "name": candidate.country_name,
                "role": candidate.role,
                "evidence_type": candidate.evidence_type,
            },
            "articles": [_article_prompt_dump(article) for article in articles],
            "verified_brave_sources": [
                _search_source_prompt_dump(source)
                for source in candidate.search_sources[:COUNTRY_IMPACT_BRAVE_RESULT_LIMIT]
            ],
            "verified_brave_query": candidate.search_query,
            "verified_relation_summary": _prompt_text(candidate.relation_summary, 500),
            "prompt_version": ISSUE_COUNTRY_IMPACT_SELECTION_PROMPT_VERSION,
        },
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _build_country_impact_query_generation_messages(
    request_payload: IssueCountryImpactSelectionRequest,
    candidate: IssueCountryImpactSelectionCandidate,
) -> list[dict[str, str]]:
    target_locale = _impact_search_locale(candidate)
    target_language = _search_language_name_for_locale(target_locale)
    system_prompt = """
You generate Brave Search queries that verify whether one news issue is actually related to a target country.

Rules:
- Return JSON only.
- Create 3 to 4 search queries.
- Use the target search language as the primary query language. English may be used for at most 1 fallback query.
- Translate or rewrite the Korean issue into search-friendly terms for the target country.
- Include the target country name or a strong local alias unless the query would clearly target domestic local coverage.
- Keep Korean proper nouns only when they are the actual searchable names.
- Prefer broad, high-recall queries over over-specific queries.
- Do not invent facts, numbers, locations, people, or policies that are not supported by the provided issue context.
""".strip()
    user_prompt = json.dumps(
        {
            "issue": {
                "title": request_payload.issue_title,
                "summary": _prompt_text(request_payload.summary, PROMPT_SUMMARY_MAX_CHARS),
                "background": _prompt_text(
                    request_payload.background,
                    PROMPT_BACKGROUND_MAX_CHARS,
                ),
                "storedSourceTitles": [
                    article.title for article in request_payload.articles[:6]
                ],
            },
            "targetCountry": {
                "code": candidate.country_code,
                "name": candidate.country_name,
                "aliases": _impact_country_aliases(candidate),
                "candidateReason": candidate.candidate_reason,
            },
            "targetSearchLanguage": target_language,
            "braveSearchLocale": target_locale,
        },
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _build_country_relevance_messages(
    request_payload: IssueCountryImpactSelectionRequest,
    candidate: IssueCountryImpactSelectionCandidate,
    query: str,
    results: list[IssueCountryImpactSearchSource],
) -> list[dict[str, str]]:
    system_prompt = """
You judge whether Brave Search results actually connect a news issue to a target country.

Rules:
- Return JSON only.
- Mark is_related true only when at least one search result directly supports that the target country is reporting, reacting to, affected by, or materially connected to the issue.
- Mark is_displayable true only when the connection is strong enough to show as a related country in the UI before the user searches manually.
- Set is_displayable false for weak indirect signals, broad market mood, generic supply-chain/finance spillovers, "limited direct impact", "could indirectly affect", or "not expected to immediately affect" style findings.
- Set is_displayable false when the best explanation is that the target country has no clear position, no strong reaction, or only a speculative/low-confidence connection.
- For stock-market or macro sentiment stories, do not show a country unless search results directly connect the issue to that country's companies, policy, market, public reaction, or official/local coverage.
- Reject results that merely share loose keywords, generic topic words, or unrelated names.
- Reject if the result only proves the base issue happened but does not connect it to the target country.
- related_source_indexes must use zero-based indexes from the provided searchResults array.
- relation_summary must briefly explain the concrete connection in Korean.
- If evidence is weak, set is_related false unless the search result itself states a clear indirect mechanism.
- If is_displayable is false, related_source_indexes should be [].
""".strip()
    user_prompt = json.dumps(
        {
            "issue": {
                "title": request_payload.issue_title,
                "summary": _prompt_text(request_payload.summary, PROMPT_SUMMARY_MAX_CHARS),
                "background": _prompt_text(
                    request_payload.background,
                    PROMPT_BACKGROUND_MAX_CHARS,
                ),
                "storedSourceTitles": [
                    article.title for article in request_payload.articles[:6]
                ],
            },
            "targetCountry": {
                "code": candidate.country_code,
                "name": candidate.country_name,
                "aliases": _impact_country_aliases(candidate),
                "candidateReason": candidate.candidate_reason,
            },
            "searchQuery": query,
            "searchResults": [
                {"index": index, **_search_source_prompt_dump(source)}
                for index, source in enumerate(results)
            ],
        },
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _country_impact_response_schema() -> dict[str, object]:
    return {
        "name": "issue_country_impact_response",
        "schema": {
            "type": "object",
            "additionalProperties": False,
            "properties": {
                "description": {"type": "string"},
            },
            "required": ["description"],
        },
        "strict": True,
    }


def _country_impact_query_generation_response_schema() -> dict[str, object]:
    return {
        "name": "issue_country_impact_search_queries",
        "strict": True,
        "schema": {
            "type": "object",
            "additionalProperties": False,
            "properties": {
                "queries": {
                    "type": "array",
                    "minItems": 3,
                    "maxItems": COUNTRY_IMPACT_BRAVE_QUERY_LIMIT,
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


def _country_impact_relevance_response_schema() -> dict[str, object]:
    return {
        "name": "issue_country_impact_relevance",
        "strict": True,
        "schema": {
            "type": "object",
            "additionalProperties": False,
            "properties": {
                "is_related": {"type": "boolean"},
                "is_displayable": {"type": "boolean"},
                "relation_summary": {"type": "string"},
                "related_source_indexes": {
                    "type": "array",
                    "items": {"type": "integer"},
                },
            },
            "required": [
                "is_related",
                "is_displayable",
                "relation_summary",
                "related_source_indexes",
            ],
        },
    }


def _country_impact_selection_response_schema() -> dict[str, object]:
    return {
        "name": "issue_country_impact_selection_response",
        "schema": {
            "type": "object",
            "additionalProperties": False,
            "properties": {
                "countries": {
                    "type": "array",
                    "maxItems": 6,
                    "items": {
                        "type": "object",
                        "additionalProperties": False,
                        "properties": {
                            "country_code": {"type": "string"},
                            "country_name": {"type": "string"},
                            "candidate_reason": {"type": "string"},
                            "role": {
                                "type": "string",
                                "enum": ["PRIMARY", "AFFECTED", "MENTIONED"],
                            },
                            "score": {"type": "number"},
                            "evidence_type": {
                                "type": "string",
                                "enum": ["EXPLICIT", "INFERRED", "MIXED"],
                            },
                            "supporting_article_ids": {
                                "type": "array",
                                "items": {"type": "string"},
                            },
                        },
                        "required": [
                            "country_code",
                            "country_name",
                            "candidate_reason",
                            "role",
                            "score",
                            "evidence_type",
                            "supporting_article_ids",
                        ],
                    },
                }
            },
            "required": ["countries"],
        },
        "strict": True,
    }


def _prompt_text(value: str | None, max_chars: int) -> str | None:
    if value is None:
        return None
    normalized = re.sub(r"\s+", " ", value).strip()
    if not normalized:
        return None
    if len(normalized) <= max_chars:
        return normalized
    return normalized[:max_chars].rstrip() + "..."


def _article_prompt_dump(
    article: IssueCountryImpactSelectionArticle,
) -> dict[str, str | None]:
    return {
        "id": article.id,
        "title": _prompt_text(article.title, PROMPT_ARTICLE_TITLE_MAX_CHARS),
        "source_name": article.source_name,
        "published_at": article.published_at,
    }


def _search_source_prompt_dump(
    source: IssueCountryImpactSearchSource,
) -> dict[str, str | None]:
    return {
        "title": _prompt_text(source.title, PROMPT_ARTICLE_TITLE_MAX_CHARS),
        "source_name": source.source_name,
        "published_at": source.published_at,
        "description": _prompt_text(source.description, 280),
        "url": source.url,
    }


def _country_prompt_dump(
    country: IssueCountryImpactSelectionCountry,
) -> dict[str, str | None]:
    return {
        "code": country.code,
        "name": country.name,
        "hint": _prompt_text(country.hint, PROMPT_COUNTRY_HINT_MAX_CHARS),
    }


def _normalize_selection_candidates(
    parsed: object,
    request_payload: IssueCountryImpactSelectionRequest,
) -> tuple[list[IssueCountryImpactSelectionCandidate], list[str]]:
    if not isinstance(parsed, dict):
        raise IssueCountryImpactServiceError("LLM selection response is not an object.")

    raw_countries = parsed.get("countries", [])
    if not isinstance(raw_countries, list):
        raise IssueCountryImpactServiceError("LLM selection countries must be a list.")

    candidate_by_code = {
        country.code.upper(): country for country in request_payload.candidate_countries
    }
    article_ids = {
        article.id for article in request_payload.articles if article.id is not None
    }
    countries: list[IssueCountryImpactSelectionCandidate] = []
    warnings: list[str] = []
    seen_codes: set[str] = set()

    for raw_item in raw_countries:
        if not isinstance(raw_item, dict):
            warnings.append("invalid_country_item")
            continue
        code = str(raw_item.get("country_code") or "").strip().upper()
        candidate = candidate_by_code.get(code)
        if candidate is None or code in seen_codes:
            warnings.append("unknown_or_duplicate_country")
            continue

        role = _normalize_enum(
            raw_item.get("role"),
            {"PRIMARY", "AFFECTED", "MENTIONED"},
            "AFFECTED",
        )
        evidence_type = _normalize_enum(
            raw_item.get("evidence_type"),
            {"EXPLICIT", "INFERRED", "MIXED"},
            "INFERRED",
        )
        score = _normalize_score(raw_item.get("score"))
        supporting_article_ids = [
            article_id
            for article_id in raw_item.get("supporting_article_ids", [])
            if isinstance(article_id, str) and article_id in article_ids
        ]
        countries.append(
            IssueCountryImpactSelectionCandidate(
                country_code=code,
                country_name=raw_item.get("country_name") or candidate.name,
                candidate_reason=_prompt_text(
                    str(raw_item.get("candidate_reason") or ""),
                    220,
                ),
                role=role,
                score=score,
                evidence_type=evidence_type,
                supporting_article_ids=supporting_article_ids[:5],
            )
        )
        seen_codes.add(code)
        if len(countries) >= 6:
            break

    return countries, sorted(set(warnings))


def _normalize_enum(value: object, allowed_values: set[str], fallback: str) -> str:
    normalized = str(value or "").strip().upper()
    return normalized if normalized in allowed_values else fallback


def _normalize_score(value: object) -> float:
    try:
        score = float(value)
    except (TypeError, ValueError):
        return 50
    return min(100, max(0, score))


def _is_weak_country_impact_signal(value: str | None) -> bool:
    normalized = re.sub(r"\s+", " ", str(value or "")).strip()
    if not normalized:
        return False
    return WEAK_COUNTRY_IMPACT_SIGNAL_PATTERN.search(normalized) is not None


def _extract_message_content(response_payload: dict[str, object]) -> str:
    choices = response_payload.get("choices")
    if not isinstance(choices, list) or not choices:
        raise IssueCountryImpactServiceError("LLM response does not contain choices.")

    first_choice = choices[0]
    if not isinstance(first_choice, dict):
        raise IssueCountryImpactServiceError("LLM response choice is invalid.")

    message = first_choice.get("message")
    if not isinstance(message, dict):
        raise IssueCountryImpactServiceError("LLM response message is invalid.")

    refusal = message.get("refusal")
    if isinstance(refusal, str) and refusal.strip():
        raise IssueCountryImpactServiceError(f"LLM refusal: {refusal.strip()}")

    content = message.get("content")
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = [
            item.get("text", "")
            for item in content
            if isinstance(item, dict) and isinstance(item.get("text"), str)
        ]
        joined = "".join(parts).strip()
        if joined:
            return joined

    raise IssueCountryImpactServiceError("LLM response content is empty.")


def _cleanup_json_text(content: str) -> str:
    normalized = content.strip()
    if normalized.startswith("```"):
        normalized = normalized.strip("`")
        if normalized.lower().startswith("json"):
            normalized = normalized[4:]
    normalized = normalized.strip()
    if normalized.startswith("{") or normalized.startswith("["):
        return normalized

    object_start = normalized.find("{")
    object_end = normalized.rfind("}")
    if object_start >= 0 and object_end > object_start:
        return normalized[object_start : object_end + 1].strip()

    array_start = normalized.find("[")
    array_end = normalized.rfind("]")
    if array_start >= 0 and array_end > array_start:
        return normalized[array_start : array_end + 1].strip()

    return normalized


def _json_error_preview(content: str) -> str:
    return re.sub(r"\s+", " ", content).strip()[:500]


def _reasoning_tokens(usage: object) -> object:
    if not isinstance(usage, dict):
        return "-"
    completion_details = usage.get("completion_tokens_details")
    if not isinstance(completion_details, dict):
        return "-"
    return completion_details.get("reasoning_tokens", "-")


def _cleanup_description(value: str) -> str:
    normalized = str(value or "").strip()
    normalized = normalized.strip('"').strip("'")
    normalized = re.sub(r"\s+", " ", normalized).strip()
    return normalized


def _inspect_description(description: str) -> list[str]:
    warnings: list[str] = []
    banned_fragments = [
        "관련 국가로 분류",
        "정책, 시장, 공급망, 외교 관계",
        "근거 기사",
        "점수",
        "연결 강도",
    ]
    if any(fragment in description for fragment in banned_fragments):
        warnings.append("template_like_phrase")
    if len(description) > MAX_DESCRIPTION_CHARS:
        warnings.append("truncated")
    return warnings


def _limit_text(value: str, max_chars: int) -> str:
    normalized = value.strip()
    if len(normalized) <= max_chars:
        return normalized
    return normalized[:max_chars].rstrip() + "..."
