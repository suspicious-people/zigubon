from __future__ import annotations

import json
import logging
import re
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from uuid import uuid4

import httpx
from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.config import settings


ISSUE_COUNTRY_IMPACT_PROMPT_VERSION = "issue-country-impact-v1"
ISSUE_COUNTRY_IMPACT_SOURCE = "llm-issue-country-impact-v1"
ISSUE_COUNTRY_IMPACT_SELECTION_PROMPT_VERSION = "issue-country-impact-selection-v1"
ISSUE_COUNTRY_IMPACT_SELECTION_SOURCE = "llm-issue-country-impact-selection-v1"
STUB_SOURCE = "stub-issue-country-impact-v1"
STUB_SELECTION_SOURCE = "stub-issue-country-impact-selection-v1"
MAX_DESCRIPTION_CHARS = 650
PROMPT_SUMMARY_MAX_CHARS = 900
PROMPT_BACKGROUND_MAX_CHARS = 900
PROMPT_ARTICLE_TITLE_MAX_CHARS = 180
PROMPT_COUNTRY_HINT_MAX_CHARS = 160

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


class IssueCountryImpactSelectionCandidate(BaseModel):
    country_code: str
    country_name: str | None = None
    role: str = "AFFECTED"
    score: float = 50
    evidence_type: str = "INFERRED"
    supporting_article_ids: list[str] = Field(default_factory=list)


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
        raise IssueCountryImpactServiceError("Invalid LLM JSON response.") from exc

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
    ) -> tuple[int, IssueCountryImpactSelectionItem]:
        response_payload = _request_country_description_chat_completion(
            request_payload,
            candidate,
            trace_id=trace_id,
        )
        content = _extract_message_content(response_payload)
        try:
            parsed = json.loads(_cleanup_json_text(content))
            description = _cleanup_description(parsed.get("description", ""))
        except (json.JSONDecodeError, AttributeError) as exc:
            raise IssueCountryImpactServiceError("Invalid LLM JSON response.") from exc

        if not description:
            raise IssueCountryImpactServiceError("LLM response description is empty.")

        return index, IssueCountryImpactSelectionItem(
            country_code=candidate.country_code,
            country_name=candidate.country_name,
            role=candidate.role,
            score=candidate.score,
            evidence_type=candidate.evidence_type,
            description=_limit_text(description, MAX_DESCRIPTION_CHARS),
            supporting_article_ids=candidate.supporting_article_ids[:5],
        )

    with ThreadPoolExecutor(max_workers=max_workers) as executor:
        futures = {
            executor.submit(generate_one, index, candidate): candidate
            for index, candidate in enumerate(candidates)
        }
        for future in as_completed(futures):
            candidate = futures[future]
            try:
                index, item = future.result()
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
You select countries that are practically affected by one Korean news issue.

Rules:
- Use the stored issue summary and stored summary articles as the grounding context.
- You may use general domain knowledge about supply chains, markets, policy, diplomacy, security, and finance, but do not invent fresh facts or citations that are not in the input.
- Select only countries with a concrete impact path. Do not select a country merely because its name appears in an article.
- If the impact path is weak, usually omit the country. Include it only when the weak/indirect nature itself is useful to explain.
- Do not include countries for generic phrases such as "global", "foreign", or "policy/market/supply chain" alone.
- Return at most 6 countries. Returning an empty list is allowed.
- country_code must be one of candidate_countries.code.
- role must be one of PRIMARY, AFFECTED, MENTIONED.
- evidence_type must be one of EXPLICIT, INFERRED, MIXED.
- supporting_article_ids must contain only IDs from the input articles and only when that article directly supports the selected country's impact path.
- Do not use articles that only prove the base event happened as country connection evidence.
- If the country is selected from indirect domain knowledge and no input article specifically supports that country's impact path, set supporting_article_ids to [] and evidence_type to INFERRED.
- Do not write country impact descriptions here. Only select countries and compact metadata.
- Return JSON only in this exact shape: {"countries":[{"country_code":"USA","country_name":"미국","role":"AFFECTED","score":72,"evidence_type":"INFERRED","supporting_article_ids":["..."]}]}.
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
- Use the stored issue summary and stored summary articles as the grounding context.
- You may use general domain knowledge about supply chains, markets, policy, diplomacy, security, and finance, but do not invent fresh facts or citations that are not in the input.
- Do not mention classification logic, scores, evidence counts, article counts, or phrases like "관련 국가로 분류".
- Do not use generic template phrases such as "정책, 시장, 공급망, 외교 관계".
- If the impact path is weak or speculative, say it is weak and explain why.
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
            "prompt_version": ISSUE_COUNTRY_IMPACT_SELECTION_PROMPT_VERSION,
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
    return normalized.strip()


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
