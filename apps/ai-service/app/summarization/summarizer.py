from __future__ import annotations

import json
import logging
import re
import time
import unicodedata
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from typing import Callable, Literal
from uuid import uuid4

import httpx
from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.config import settings
from app.summarization.translator import translate_text

logger = logging.getLogger("ai_service.summarization")

IssueType = Literal["ROOT", "SUB"]
RelevanceDecision = Literal["include", "exclude", "uncertain"]
SummaryFallbackType = Literal["NORMAL", "EXTRACTIVE_FALLBACK", "EMPTY_FALLBACK"]

NEWS_SUMMARY_PROMPT_VERSION = "news-summary-v11"
MAX_RELEVANCE_CANDIDATE_ARTICLES = 100
MAX_RELEVANCE_BATCH_ARTICLES = 12
MIN_ROOT_SUMMARY_ARTICLES_FOR_PROMPT = 2
MIN_SUB_SUMMARY_ARTICLES_FOR_PROMPT = 1
MAX_SUMMARY_ARTICLES_FOR_PROMPT = 8
MAX_ARTICLE_CONTENT_CHARS = 2200
MAX_RELEVANCE_ARTICLE_CONTENT_CHARS = 900
MAX_SUMMARY_SNIPPET_CHARS = 1200
MAX_TITLE_CHARS = 260
MAX_SUMMARY_CHARS = 420
MAX_BACKGROUND_CHARS = 1300
MAX_KEYWORD_HINTS = 10
MAX_KEYWORD_HINT_CHARS = 24
BACKGROUND_BLOCK_COUNT = 3
VECTOR_SELECTION_CANDIDATE_LIMIT = 20
VECTOR_SELECTION_ROOT_MAX_ARTICLES = 8
VECTOR_SELECTION_SUB_MAX_ARTICLES = 5
VECTOR_SELECTION_MMR_LAMBDA = 0.7
VECTOR_SELECTION_SIMILARITY_WEIGHT = 0.45
VECTOR_SELECTION_RANK_WEIGHT = 0.25
VECTOR_SELECTION_KEYWORD_WEIGHT = 0.20
VECTOR_SELECTION_RECENCY_WEIGHT = 0.10
DETERMINISTIC_RELEVANCE_MIN_SCORE = 0.25
DETERMINISTIC_RELEVANCE_FALLBACK_MIN_SCORE = 0.12
SIMILARITY_STOPWORDS = {"기사", "관련", "대한", "있다", "했다", "한다"}
GENERIC_KEYWORD_STOPWORDS = SIMILARITY_STOPWORDS | {
    "경제",
    "국제",
    "뉴스",
    "내용",
    "문제",
    "분석",
    "사회",
    "상황",
    "영향",
    "이슈",
    "전개",
    "정치",
    "주요",
    "현재",
    "흐름",
}
ISSUE_ANCHOR_STOPWORDS = SIMILARITY_STOPWORDS | {
    "가능성",
    "검토",
    "공개",
    "관련",
    "논란",
    "디자인",
    "모델",
    "발표",
    "사진",
    "속보",
    "신형",
    "예정",
    "의혹",
    "조사",
    "최초",
    "출시",
    "체포",
    "혐의",
    "확대",
}
BACKGROUND_STAGE_NAMES = (
    "배경",
    "전개",
    "현재 상황",
)
BACKGROUND_HEADER_PATTERN = re.compile(
    r"^(.+?)\s+-\s+(" + "|".join(re.escape(stage) for stage in BACKGROUND_STAGE_NAMES) + r")$"
)
BLOCKING_QUALITY_WARNINGS = {
    "summary_not_korean",
    "background_not_korean",
    "background_format_invalid",
    "summary_sentence_count_invalid",
    "summary_too_short",
    "background_too_short",
    "forbidden_system_phrase",
    "unsupported_numeric_claim",
}
FORBIDDEN_SYSTEM_PHRASE_PATTERNS = (
    re.compile(r"근거가\s*부족"),
    re.compile(r"더\s*많은\s*(기사|정보|본문)"),
    re.compile(r"관련\s*기사\s*\d*\s*건?"),
    re.compile(r"제공된\s*기사"),
    re.compile(r"본문이\s*모이면"),
    re.compile(r"요약할\s*수\s*없"),
    re.compile(r"정보가\s*제한"),
    re.compile(r"정보가\s*충분하지"),
    re.compile(r"아직\s*확인"),
    re.compile(r"확인하기\s*어렵"),
    re.compile(r"현재\s*연결된\s*기사"),
    re.compile(r"우선\s*흐름"),
    re.compile(r"기사\s*\d+\s*건"),
    re.compile(r"\d+\s*건의\s*기사"),
    re.compile(r"수집\s*상태"),
    re.compile(r"요약\s*실패"),
)
STAGE_ALIASES = {
    "배경": "배경",
    "기본 배경": "배경",
    "발단": "전개",
    "전개": "전개",
    "갈등/문제 발생": "전개",
    "갈등": "전개",
    "문제 발생": "전개",
    "상황 확대": "전개",
    "최근 전개": "현재 상황",
    "최근 상황": "현재 상황",
    "현재": "현재 상황",
    "현재상황": "현재 상황",
    "현재 상황": "현재 상황",
}


@dataclass(frozen=True)
class BackgroundBlock:
    title: str
    stage: str
    content: str


@dataclass(frozen=True)
class ArticleRelevanceResult:
    article_id: str
    decision: RelevanceDecision
    connection_type: str
    confidence: float
    reason: str


@dataclass(frozen=True)
class RelevantArticleCandidate:
    article: "NewsSummaryArticlePayload"
    confidence: float
    connection_type: str
    reason: str


@dataclass(frozen=True)
class ExtractiveFallbackEvidence:
    content_sentences: list[str]
    content_clauses: list[str]
    title_clauses: list[str]
    keywords: list[str]


@dataclass
class NewsSummaryGenerationMetrics:
    """llm_call_count includes relevance checks, summary generation, and repair calls."""

    candidate_count: int
    selected_count: int = 0
    used_article_count: int = 0
    fallback_type: SummaryFallbackType = "NORMAL"
    llm_call_count: int = 0
    repair_call_count: int = 0
    vector_selection_enabled: bool = False
    vector_eligible_count: int = 0
    vector_selection_applied: bool = False
    vector_fallback_to_deterministic: bool = False


class NewsSummaryArticlePayload(BaseModel):
    id: str
    title: str
    content: str | None = None
    url: str | None = None
    source_name: str | None = None
    published_at: str | None = None
    language: str | None = None
    category: str | None = None
    cluster_score: float | None = None
    vector_similarity: float | None = None

    @field_validator("id", "title", mode="before")
    @classmethod
    def normalize_required_text(cls, value: str) -> str:
        if value is None:
            return ""
        return str(value).strip()

    @field_validator(
        "content",
        "url",
        "source_name",
        "published_at",
        "language",
        "category",
        mode="before",
    )
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = str(value).strip()
        return normalized or None

    @field_validator("cluster_score", "vector_similarity", mode="before")
    @classmethod
    def normalize_optional_float(cls, value: object) -> float | None:
        if value is None:
            return None
        if isinstance(value, str) and not value.strip():
            return None
        try:
            return float(value)
        except (TypeError, ValueError):
            return None

    @model_validator(mode="after")
    def validate_article(self) -> "NewsSummaryArticlePayload":
        if not self.id:
            raise ValueError("article id is required.")
        if not self.title:
            raise ValueError("article title is required.")
        return self


class NewsSummaryRequest(BaseModel):
    issue_id: str
    issue_type: IssueType = "ROOT"
    title: str
    keywords: list[str] = Field(default_factory=list)
    country_code: str | None = None
    country_name: str | None = None
    article_count: int | None = None
    hot_score: float | None = None
    articles: list[NewsSummaryArticlePayload] = Field(default_factory=list)

    @field_validator("issue_id", "title", mode="before")
    @classmethod
    def normalize_required_text(cls, value: str) -> str:
        if value is None:
            return ""
        return str(value).strip()

    @field_validator("country_code", "country_name", mode="before")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = str(value).strip()
        return normalized or None

    @field_validator("keywords", mode="before")
    @classmethod
    def normalize_keywords(cls, value: list[str] | str | None) -> list[str]:
        if value is None:
            return []
        if isinstance(value, str):
            items = value.split(",")
        else:
            items = value

        normalized: list[str] = []
        seen: set[str] = set()
        for item in items:
            text = str(item).strip()
            if not text:
                continue
            key = text.lower()
            if key in seen:
                continue
            seen.add(key)
            normalized.append(text[:80])
        return normalized[:12]

    @model_validator(mode="after")
    def validate_request(self) -> "NewsSummaryRequest":
        if not self.issue_id:
            raise ValueError("issue_id is required.")
        if not self.title:
            raise ValueError("title is required.")
        return self


class NewsSummaryResponse(BaseModel):
    issue_id: str
    issue_type: IssueType
    summary_ko: str
    background_ko: str
    keywords: list[str] = Field(default_factory=list)
    prompt_version: str = NEWS_SUMMARY_PROMPT_VERSION
    model: str
    fallback_type: SummaryFallbackType = "NORMAL"
    used_article_ids: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class NewsSummaryServiceError(RuntimeError):
    """Raised when news summary generation cannot return a valid result."""


def summarize_issue(issue_id: str, language: str = "ko") -> str:
    base = f"Summary for {issue_id}"
    return translate_text(base, language)


def summarize_news_issue(
    request_payload: NewsSummaryRequest,
    trace_id: str | None = None,
) -> NewsSummaryResponse:
    started_at = time.perf_counter()
    candidate_articles = _select_relevance_candidate_articles(
        request_payload.articles
    )
    metrics = NewsSummaryGenerationMetrics(candidate_count=len(candidate_articles))

    if not candidate_articles:
        return _with_summary_generation_metrics(
            _build_empty_fallback_summary(
                request_payload,
                warnings=["source_articles_not_found", "empty_fallback"],
            ),
            request_payload,
            metrics,
            started_at,
            trace_id,
        )

    llm_unavailable_warnings: list[str] = []
    if settings.llm_provider.lower() == "stub":
        llm_unavailable_warnings.append("llm_provider_stub")
    if not settings.gms_key.strip():
        llm_unavailable_warnings.append("gms_key_missing")

    minimum_prompt_articles = _min_summary_articles_for_prompt(
        request_payload.issue_type
    )
    if len(candidate_articles) < minimum_prompt_articles:
        prompt_articles, relevance_warnings = _select_deterministic_prompt_articles(
            request_payload,
            candidate_articles,
            trace_id=trace_id,
            metrics=metrics,
        )
        metrics.selected_count = len(prompt_articles)
        validated_request_payload = request_payload.model_copy(
            update={"articles": prompt_articles}
        )
        return _with_summary_generation_metrics(
            _build_extractive_fallback_summary(
                validated_request_payload,
                [article.id for article in prompt_articles],
                warnings=[
                    *relevance_warnings,
                    "summary_candidate_below_llm_minimum",
                    *llm_unavailable_warnings,
                    "extractive_fallback",
                ],
            ),
            validated_request_payload,
            metrics,
            started_at,
            trace_id,
        )

    if llm_unavailable_warnings:
        prompt_articles, relevance_warnings = _select_deterministic_prompt_articles(
            request_payload,
            candidate_articles,
            trace_id=trace_id,
            metrics=metrics,
        )
        metrics.selected_count = len(prompt_articles)
        validated_request_payload = request_payload.model_copy(
            update={"articles": prompt_articles}
        )
        return _with_summary_generation_metrics(
            _build_extractive_fallback_summary(
                validated_request_payload,
                [article.id for article in prompt_articles],
                warnings=[
                    *relevance_warnings,
                    *llm_unavailable_warnings,
                    "extractive_fallback",
                ],
            ),
            validated_request_payload,
            metrics,
            started_at,
            trace_id,
        )

    try:
        prompt_articles, relevance_warnings = _filter_relevant_prompt_articles(
            request_payload,
            candidate_articles,
            trace_id=trace_id,
            metrics=metrics,
        )
    except NewsSummaryServiceError as exc:
        prompt_articles, relevance_warnings = _select_deterministic_prompt_articles(
            request_payload,
            candidate_articles,
            trace_id=trace_id,
            metrics=metrics,
        )
        metrics.selected_count = len(prompt_articles)
        validated_request_payload = request_payload.model_copy(
            update={"articles": prompt_articles}
        )
        relevance_failure_warning = (
            "relevance_rejected_all"
            if "rejected all" in str(exc).lower()
            else "relevance_validation_failed"
        )
        logger.warning(
            "[summary][%s] relevance_validation_failed issue_id=%s reason=%s fallback=extractive",
            trace_id or "-",
            request_payload.issue_id,
            str(exc),
        )
        return _with_summary_generation_metrics(
            _build_extractive_fallback_summary(
                validated_request_payload,
                [article.id for article in prompt_articles],
                warnings=[
                    "article_relevance_llm_checked",
                    relevance_failure_warning,
                    *relevance_warnings,
                    "extractive_fallback",
                ],
            ),
            validated_request_payload,
            metrics,
            started_at,
            trace_id,
        )

    validated_request_payload = request_payload.model_copy(
        update={"articles": prompt_articles}
    )
    used_article_ids = [article.id for article in prompt_articles]
    metrics.selected_count = len(prompt_articles)
    metrics.used_article_count = len(used_article_ids)

    try:
        metrics.llm_call_count += 1
        response_payload = _request_chat_completion(
            validated_request_payload,
            prompt_articles,
            trace_id=trace_id,
        )
        content = _extract_message_content(response_payload)
    except NewsSummaryServiceError as exc:
        logger.warning(
            "[summary][%s] llm_request_failed issue_id=%s reason=%s fallback=extractive",
            trace_id or "-",
            request_payload.issue_id,
            str(exc),
        )
        return _with_summary_generation_metrics(
            _build_extractive_fallback_summary(
                validated_request_payload,
                used_article_ids,
                warnings=[
                    *relevance_warnings,
                    "llm_request_failed",
                    "extractive_fallback",
                ],
            ),
            validated_request_payload,
            metrics,
            started_at,
            trace_id,
        )

    repair_attempts_remaining = max(0, settings.openai_news_summary_repair_max_attempts)
    try:
        summary_text, background_text, keywords = _parse_summary_json(
            content,
            validated_request_payload,
        )
        warnings: list[str] = [*relevance_warnings]
    except NewsSummaryServiceError:
        repair_warnings: list[str] = []
        if repair_attempts_remaining > 0:
            repair_attempts_remaining -= 1
            repaired = _repair_generated_summary(
                validated_request_payload,
                raw_output=content,
                summary_text="",
                background_text="",
                reason="json_parse_failed",
                trace_id=trace_id,
                metrics=metrics,
            )
        else:
            repaired = None
            repair_warnings.append("repair_skipped_limit_reached")
        if repaired is None:
            return _with_summary_generation_metrics(
                _build_extractive_fallback_summary(
                    validated_request_payload,
                    used_article_ids,
                    warnings=[
                        *relevance_warnings,
                        "llm_json_invalid",
                        *repair_warnings,
                        "repair_failed",
                        "extractive_fallback",
                    ],
                ),
                validated_request_payload,
                metrics,
                started_at,
                trace_id,
            )
        summary_text, background_text = repaired
        keywords = _refine_response_keywords(
            [],
            validated_request_payload,
            summary_text,
            background_text,
        )
        warnings = [
            *relevance_warnings,
            "llm_json_invalid",
            "repair_succeeded",
        ]

    summary_text, background_text, normalization_warnings = _normalize_generated_output(
        validated_request_payload,
        summary_text,
        background_text,
    )
    warnings.extend(normalization_warnings)

    quality_warnings = _inspect_summary_quality(
        validated_request_payload,
        summary_text,
        background_text,
    )
    blocking_warnings = [
        warning for warning in quality_warnings if warning in BLOCKING_QUALITY_WARNINGS
    ]
    if blocking_warnings:
        if repair_attempts_remaining > 0:
            warnings.append("repair_attempted")
            repair_attempts_remaining -= 1
            repaired = _repair_generated_summary(
                validated_request_payload,
                raw_output="",
                summary_text=summary_text,
                background_text=background_text,
                reason=",".join(blocking_warnings),
                trace_id=trace_id,
                metrics=metrics,
            )
        else:
            repaired = None
            warnings.append("repair_skipped_limit_reached")
        if repaired is not None:
            repaired_summary, repaired_background = repaired
            (
                summary_text,
                background_text,
                repair_normalization_warnings,
            ) = _normalize_generated_output(
                validated_request_payload,
                repaired_summary,
                repaired_background,
            )
            warnings.extend(
                [
                    *quality_warnings,
                    "repair_succeeded",
                    *repair_normalization_warnings,
                ]
            )
            quality_warnings = _inspect_summary_quality(
                validated_request_payload,
                summary_text,
                background_text,
            )
            blocking_warnings = [
                warning
                for warning in quality_warnings
                if warning in BLOCKING_QUALITY_WARNINGS
            ]
        else:
            warnings.append("repair_failed")

    warnings.extend(quality_warnings)
    if not summary_text or not background_text or blocking_warnings:
        return _with_summary_generation_metrics(
            _build_extractive_fallback_summary(
                validated_request_payload,
                used_article_ids,
                warnings=[*warnings, "extractive_fallback"],
            ),
            validated_request_payload,
            metrics,
            started_at,
            trace_id,
        )

    result = NewsSummaryResponse(
        issue_id=validated_request_payload.issue_id,
        issue_type=validated_request_payload.issue_type,
        summary_ko=_limit_text(summary_text, MAX_SUMMARY_CHARS),
        background_ko=_limit_display_text(background_text, MAX_BACKGROUND_CHARS),
        keywords=keywords,
        model=settings.openai_news_summary_model,
        fallback_type="NORMAL",
        used_article_ids=used_article_ids,
        warnings=list(dict.fromkeys(warnings)),
    )
    logger.info(
        "[summary][%s] summarize_done issue_id=%s issue_type=%s total_ms=%.1f summary_length=%s background_length=%s warnings=%s",
        trace_id or "-",
        validated_request_payload.issue_id,
        validated_request_payload.issue_type,
        (time.perf_counter() - started_at) * 1000,
        len(result.summary_ko),
        len(result.background_ko),
        ",".join(warnings) or "-",
    )
    return _with_summary_generation_metrics(
        result,
        validated_request_payload,
        metrics,
        started_at,
        trace_id,
    )


def _with_summary_generation_metrics(
    response: NewsSummaryResponse,
    request_payload: NewsSummaryRequest,
    metrics: NewsSummaryGenerationMetrics,
    started_at: float,
    trace_id: str | None = None,
) -> NewsSummaryResponse:
    metrics.fallback_type = response.fallback_type
    metrics.used_article_count = len(response.used_article_ids)
    logger.info(
        "[summary][%s] generation_metrics issue_id=%s issue_type=%s candidate_count=%d selected_count=%d used_article_count=%d fallback_type=%s llm_call_count=%d repair_call_count=%d vector_selection_enabled=%s vector_eligible_count=%d vector_selection_applied=%s vector_fallback_to_deterministic=%s elapsed_ms=%.1f warnings=%s",
        trace_id or "-",
        request_payload.issue_id,
        request_payload.issue_type,
        metrics.candidate_count,
        metrics.selected_count,
        metrics.used_article_count,
        metrics.fallback_type,
        metrics.llm_call_count,
        metrics.repair_call_count,
        metrics.vector_selection_enabled,
        metrics.vector_eligible_count,
        metrics.vector_selection_applied,
        metrics.vector_fallback_to_deterministic,
        (time.perf_counter() - started_at) * 1000,
        ",".join(response.warnings) or "-",
    )
    return response


def _request_chat_completion(
    request_payload: NewsSummaryRequest,
    prompt_articles: list[NewsSummaryArticlePayload],
    trace_id: str | None = None,
) -> dict[str, object]:
    return _post_chat_completion(
        messages=_build_messages(request_payload, prompt_articles),
        model=settings.openai_news_summary_model,
        reasoning_effort=settings.openai_news_summary_reasoning_effort,
        max_completion_tokens=settings.openai_news_summary_max_completion_tokens,
        trace_id=trace_id,
        purpose="summary",
    )


def _request_article_relevance_completion(
    request_payload: NewsSummaryRequest,
    prompt_articles: list[NewsSummaryArticlePayload],
    trace_id: str | None = None,
) -> dict[str, object]:
    return _post_chat_completion(
        messages=_build_article_relevance_messages(request_payload, prompt_articles),
        model=settings.openai_news_summary_relevance_model,
        reasoning_effort=settings.openai_news_summary_relevance_reasoning_effort,
        max_completion_tokens=settings.openai_news_summary_relevance_max_completion_tokens,
        trace_id=trace_id,
        purpose="relevance",
        response_schema=_article_relevance_response_schema(),
    )


def _request_article_relevance_review_completion(
    request_payload: NewsSummaryRequest,
    prompt_articles: list[NewsSummaryArticlePayload],
    trace_id: str | None = None,
) -> dict[str, object]:
    return _post_chat_completion(
        messages=_build_article_relevance_review_messages(
            request_payload,
            prompt_articles,
        ),
        model=settings.openai_news_summary_relevance_review_model,
        reasoning_effort=settings.openai_news_summary_relevance_review_reasoning_effort,
        max_completion_tokens=settings.openai_news_summary_relevance_review_max_completion_tokens,
        trace_id=trace_id,
        purpose="relevance_review",
        response_schema=_article_relevance_response_schema(),
    )


def _request_repair_completion(
    request_payload: NewsSummaryRequest,
    raw_output: str,
    summary_text: str,
    background_text: str,
    reason: str,
    trace_id: str | None = None,
) -> dict[str, object]:
    return _post_chat_completion(
        messages=_build_repair_messages(
            request_payload,
            raw_output=raw_output,
            summary_text=summary_text,
            background_text=background_text,
            reason=reason,
        ),
        model=settings.openai_news_summary_repair_model,
        reasoning_effort=settings.openai_news_summary_repair_reasoning_effort,
        max_completion_tokens=settings.openai_news_summary_repair_max_completion_tokens,
        trace_id=trace_id,
        purpose="repair",
    )


def _post_chat_completion(
    messages: list[dict[str, str]],
    model: str,
    reasoning_effort: str,
    max_completion_tokens: int,
    trace_id: str | None = None,
    purpose: str = "summary",
    response_schema: dict[str, object] | None = None,
) -> dict[str, object]:
    payload = {
        "model": model,
        "reasoning_effort": reasoning_effort,
        "max_completion_tokens": max_completion_tokens,
        "response_format": {
            "type": "json_schema",
            "json_schema": response_schema or _news_summary_response_schema(),
        },
        "messages": messages,
    }
    client_request_id = trace_id or str(uuid4())
    started_at = time.perf_counter()
    try:
        with httpx.Client(
            timeout=settings.openai_news_summary_timeout_seconds,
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
            "[summary][%s] llm_http_done purpose=%s status=%s elapsed_ms=%.1f model=%s reasoning_effort=%s total_tokens=%s reasoning_tokens=%s",
            trace_id or "-",
            purpose,
            response.status_code,
            (time.perf_counter() - started_at) * 1000,
            model,
            reasoning_effort,
            usage.get("total_tokens") if isinstance(usage, dict) else "-",
            completion_details.get("reasoning_tokens", "-"),
        )
        return response_payload
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise NewsSummaryServiceError(
            f"LLM HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise NewsSummaryServiceError("LLM read timeout.") from exc
    except httpx.RequestError as exc:
        raise NewsSummaryServiceError(
            f"LLM connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise NewsSummaryServiceError("LLM returned malformed JSON payload.") from exc


def _build_messages(
    request_payload: NewsSummaryRequest,
    prompt_articles: list[NewsSummaryArticlePayload],
) -> list[dict[str, str]]:
    system_prompt = _build_system_prompt(request_payload.issue_type)
    user_prompt = json.dumps(
        _compact_issue_payload(request_payload, prompt_articles),
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _build_repair_messages(
    request_payload: NewsSummaryRequest,
    raw_output: str,
    summary_text: str,
    background_text: str,
    reason: str,
) -> list[dict[str, str]]:
    system_prompt = f"""
당신은 뉴스 요약 결과 형식 보정기입니다.
이미 생성된 결과의 의미를 최대한 보존하되, 출력 형식과 금지 문구만 고치세요.
새로운 사실, 원인, 수치, 전망, 평가를 추가하지 마세요.
기사 개수, 수집 상태, 요약 실패, 근거 부족 같은 시스템 내부 사정은 절대 쓰지 마세요.
summary_ko는 2~3문장으로 정리하세요.
첫 문장은 35~45자 안팎으로 짧게 작성하고, 이슈의 핵심 사건이나 쟁점을 바로 설명하세요.
둘째 문장과 셋째 문장은 현재 반응, 논란, 쟁점, 앞으로 살펴볼 부분을 짧게 설명하세요.
각 문장은 가능하면 45~70자 안팎으로 작성하세요.
summary_ko에는 세부 배경 설명을 길게 넣지 말고, 배경, 원인, 흐름 설명은 background_ko로 보내세요.
background_ko는 정확히 3개의 배경 블록으로 작성하세요.
사용할 단계명은 "{BACKGROUND_STAGE_NAMES[0]}", "{BACKGROUND_STAGE_NAMES[1]}", "{BACKGROUND_STAGE_NAMES[2]}"입니다.
단계는 반드시 "{BACKGROUND_STAGE_NAMES[0]} → {BACKGROUND_STAGE_NAMES[1]} → {BACKGROUND_STAGE_NAMES[2]}" 순서로 작성하세요.
각 블록 첫 줄은 "내용이 드러나는 짧은 소제목 - 단계명" 형식이고, 둘째 줄은 쉬운 설명 1~2문장입니다.
첫 줄에서 단계명만 단독 소제목으로 쓰지 마세요.
마크다운, 번호 목록, 출처 URL, 이모지는 쓰지 마세요.
출력은 JSON만 반환하세요.
""".strip()
    user_prompt = json.dumps(
        {
            "prompt_version": NEWS_SUMMARY_PROMPT_VERSION,
            "repair_reason": reason,
            "issue": {
                "id": request_payload.issue_id,
                "type": request_payload.issue_type,
                "title": _limit_text(request_payload.title, MAX_TITLE_CHARS),
                "keywords": request_payload.keywords[:8],
            },
            "generated": {
                "raw_output": _limit_text(raw_output, 2500),
                "summary_ko": _limit_text(summary_text, MAX_SUMMARY_CHARS),
                "background_ko": _limit_display_text(
                    background_text,
                    MAX_BACKGROUND_CHARS,
                ),
            },
        },
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _build_article_relevance_messages(
    request_payload: NewsSummaryRequest,
    prompt_articles: list[NewsSummaryArticlePayload],
) -> list[dict[str, str]]:
    system_prompt = """
당신은 뉴스 이슈 요약에 사용할 기사 관련성 판별기입니다.
목표는 완전히 관계없는 기사만 제외하고, 이슈 핵심과 연결되는 후보 기사는 요약 근거로 유지하는 것입니다.
입력된 이슈 제목, 키워드, 국가, 기사 제목과 본문을 비교해 이슈 요약의 근거로 사용할 수 있는지 판단하세요.
제목이나 본문 중 하나라도 이슈 제목, 키워드, 주요 주체, 사건, 정책, 시장 흐름, 원인 또는 파급효과와 명확히 연결되면 include로 판단하세요.
본문이 짧거나 번역이 어색해도 제목이 이슈 핵심과 명확히 연결되면 include로 판단하세요.
확실한 연결 고리는 같은 고유명사, 같은 사건명, 같은 정책/제도, 같은 시장 지표, 직접적인 원인, 직접적인 결과, 같은 논쟁의 당사자 중 하나 이상이 확인되는 경우입니다.
같은 국가나 같은 카테고리라는 이유만으로는 include로 판단하지 마세요.
연예, 스포츠, 생활 정보, 인터뷰, 광고성 기사처럼 이슈 핵심과 명백히 다른 주제는 exclude로 판단하세요.
판단 근거가 부족하지만 연결 가능성이 완전히 사라지지 않은 경우만 uncertain으로 두세요.
최소 개수를 맞추려고 완전히 관계없는 기사를 include로 판단하지 마세요.
반드시 입력에 있는 article id만 반환하세요.
출력은 JSON만 반환하세요.
""".strip()
    user_prompt = json.dumps(
        _compact_relevance_payload(request_payload, prompt_articles),
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _build_article_relevance_review_messages(
    request_payload: NewsSummaryRequest,
    prompt_articles: list[NewsSummaryArticlePayload],
) -> list[dict[str, str]]:
    system_prompt = """
당신은 뉴스 이슈 요약에 사용할 기사 관련성 최종 판별기입니다.
앞선 판별에서 uncertain으로 남은 기사만 입력됩니다.
각 기사를 include 또는 exclude 중 하나로 최종 판단하세요.
이슈 핵심과 확인 가능한 연결 고리가 하나라도 있으면 include, 같은 국가/분야 정도의 약한 공통점뿐이면 exclude입니다.
완전히 관계없는 기사가 요약 근거에 들어가지 않도록 하되, 원인·결과·파급효과로 연결되는 보조 기사는 include로 유지하세요.
uncertain은 사용하지 마세요.
반드시 입력에 있는 article id만 반환하세요.
출력은 JSON만 반환하세요.
""".strip()
    user_prompt = json.dumps(
        _compact_relevance_payload(request_payload, prompt_articles),
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _build_system_prompt(issue_type: IssueType) -> str:
    issue_focus = (
        "메인 이슈(ROOT)는 여러 기사와 하위 흐름을 관통하는 핵심 변화, 원인, 파급효과를 묶어 설명하세요."
        if issue_type == "ROOT"
        else "서브 이슈(SUB)는 상위 이슈 안의 구체 쟁점 하나에 집중하고, 큰 흐름을 반복하지 마세요."
    )

    prompt = f"""
당신은 한국어 뉴스 서비스의 이슈 요약 편집자이자 쉬운 설명을 쓰는 작성자입니다.
입력으로 제공된 기사 제목, 본문, 번역문, 키워드, 이슈 메타데이터만 근거로 사용하세요.
입력에 없는 사실, 수치, 원인, 전망, 인물 평가는 만들지 마세요.
기사끼리 강조점이 다르거나 아직 확인되지 않은 내용은 딱딱하게 단정하지 마세요. "~로 다뤄지고 있어요", "~가 쟁점으로 언급되고 있어요"처럼 조심스럽게 설명하세요.
기사 개수, 수집 상태, 요약 실패, 근거 부족, 더 많은 정보가 필요하다는 식의 시스템 내부 사정은 절대 쓰지 마세요.
{issue_focus}

출력은 JSON만 반환하세요.
summary_ko는 2~3문장으로 작성하세요.
첫 문장은 35~45자 안팎으로 짧게 작성하고, 이슈의 핵심 사건이나 쟁점을 바로 설명하세요.
둘째 문장과 셋째 문장은 현재 반응, 논란, 쟁점, 앞으로 살펴볼 부분을 짧게 설명하세요.
각 문장은 가능하면 45~70자 안팎으로 작성하세요.
summary_ko에는 세부 배경 설명을 길게 넣지 마세요. 배경, 원인, 흐름 설명은 background_ko로 보내세요.
summary_ko는 사용자가 카드에서 빠르게 읽을 수 있는 짧은 요약이어야 합니다.
summary_ko도 딱딱한 기사체로 쓰지 마세요. 모든 문장이 "~다", "~습니다"로 끝나는 문어체가 되지 않게 하고, "커졌어요", "이어지고 있어요", "지켜볼 부분이에요"처럼 친절한 설명 말투를 섞어 쓰세요.
summary_ko는 너무 가볍게 말하지 말고, 뉴스 서비스에 어울리는 차분한 말투를 유지하세요.
keywords는 기사, 요약, keyword_hints에 근거한 한국어 핵심 검색어 3~7개로 작성하세요.
국가, 기업, 정책, 사건, 산업, 시장 지표처럼 구체적인 명사구를 우선하고, "경제", "정치", "이슈", "관련", "상황" 같은 일반 단어만 단독으로 쓰지 마세요.
background_ko는 기사 내용을 다시 늘어놓는 요약이 아니라, 처음 보는 사람이 "왜 이런 일이 생겼고 지금 어디까지 왔는지" 이해하도록 돕는 배경지식입니다.
background_ko는 정확히 3개의 배경 블록으로 쓰세요.
각 배경 블록은 반드시 두 줄로 쓰고, 블록 사이는 빈 줄 하나로 구분하세요.
첫 줄은 "내용이 드러나는 짧은 소제목 - 단계명" 형식으로 쓰세요. 예: "반도체 수요가 다시 커졌어요 - 배경"
첫 줄에서 "배경", "전개", "현재 상황" 같은 단계명만 단독 소제목으로 쓰지 마세요. 단계명 앞에는 반드시 구체적인 내용형 소제목이 있어야 합니다.
둘째 줄은 쉬운 설명 1~2문장입니다. 본문 끝에 "(배경)"처럼 단계명을 괄호로 다시 붙이지 마세요.
사용할 수 있는 단계명은 "배경", "전개", "현재 상황"입니다. 단계는 반드시 "배경 → 전개 → 현재 상황" 순서로 쓰세요.
예를 들어 금 가격 이슈라면 기사에 근거가 있을 때 지정학적 불안, 물가 상승, 금리와 달러의 가격 변화, 중앙은행의 매입 같은 요인이 금 가격이나 금 보유 확대와 어떻게 이어졌는지 쉬운 흐름으로 설명하세요.
짧게 압축한 은유나 비유 표현을 쓰지 마세요. 예를 들어 '함정', '폭탄', '공포', '충격파' 같은 말은 제목에 있더라도 '투자 위험', '불확실성', '가격 하락 가능성', '시장 영향'처럼 구체적인 의미로 풀어 쓰세요.
문장은 일반 사용자가 쉽게 읽을 수 있는 자연스러운 한국어 설명문으로 쓰세요.
전문 용어는 필요할 때만 쓰고, 달러 변동은 '달러의 가격 변화', 매매 시점은 '거래 시점을 판단하는 일'처럼 가능한 한 쉽게 풀어 쓰세요.
근거가 보도라는 점은 필요할 때만 자연스럽게 녹이세요. 같은 표현을 반복하지 마세요.
마크다운, 번호 목록, 출처 URL, 이모지는 쓰지 마세요.

좋은 background_ko 예시 1:
오래 쌓인 이민과 정착 문제 - 배경
전쟁과 경제난을 피해 유럽으로 온 사람들이 늘면서, 여러 나라에서는 이민자 정착과 사회 통합 문제가 계속 쌓여 왔어요.

한 사건이 논쟁의 불씨가 됐어요 - 전개
최근 특정 사건이 알려지면서 이민 정책을 더 엄격히 봐야 한다는 목소리와 차별을 경계해야 한다는 목소리가 함께 커졌어요.

서로 다른 해석이 부딪히는 상황 - 현재 상황
현재 상황을 한쪽으로 단정하기는 어려워요. 다만 같은 사건을 두고 안전 문제로 보는 시각과 공동체 갈등으로 보는 시각이 함께 나타나고 있어요.

좋은 background_ko 예시 2:
모두가 반도체를 원해요 - 배경
AI 서버와 고성능 메모리 수요가 늘면서 한국 수출에서 반도체가 다시 중요한 역할을 하고 있어요.

수출 지표가 기대를 키웠어요 - 전개
최근 수출액이 크게 늘었다는 기사들이 나오면서 기업 실적과 경기 회복에 대한 기대도 같이 커졌어요.

수요가 이어질지가 쟁점이에요 - 현재 상황
현재는 반도체 수요가 얼마나 지속될지와 특정 품목 의존이 커지는 흐름을 함께 살펴볼 필요가 있어요.
""".strip()
    completion_rules = """
summary_ko의 모든 문장은 완전한 한국어 문장으로 끝까지 마무리하세요.
마지막 문장은 쉼표, 조사, 연결어, 날짜 표현 중간에서 끊지 말고 반드시 자연스러운 종결어미와 마침표로 끝내세요.
summary_ko를 길이 제한에 맞추기 위해 자를 때는 문장 중간을 자르지 말고, 더 짧은 완전한 문장으로 다시 작성하세요.
""".strip()
    return f"{prompt}\n{completion_rules}"


def _compact_issue_payload(
    request_payload: NewsSummaryRequest,
    prompt_articles: list[NewsSummaryArticlePayload],
) -> dict[str, object]:
    return {
        "prompt_version": NEWS_SUMMARY_PROMPT_VERSION,
        "issue": {
            "id": request_payload.issue_id,
            "type": request_payload.issue_type,
            "title": _limit_text(request_payload.title, MAX_TITLE_CHARS),
            "keywords": request_payload.keywords,
            "country": {
                "code": request_payload.country_code,
                "name": request_payload.country_name,
            },
            "article_count": request_payload.article_count,
            "hot_score": request_payload.hot_score,
        },
        "keyword_hints": _build_keyword_hints(request_payload, prompt_articles),
        "articles": [
            {
                "rank": index + 1,
                "id": article.id,
                "title": _limit_text(article.title, MAX_TITLE_CHARS),
                "content": _limit_text(
                    article.content or article.title,
                    MAX_ARTICLE_CONTENT_CHARS,
                ),
                "source_name": article.source_name,
                "published_at": article.published_at,
                "language": article.language,
                "category": article.category,
            }
            for index, article in enumerate(prompt_articles)
        ],
    }


def _build_keyword_hints(
    request_payload: NewsSummaryRequest,
    prompt_articles: list[NewsSummaryArticlePayload],
) -> list[str]:
    scores: dict[str, float] = {}
    display_by_key: dict[str, str] = {}

    def add_candidate(value: str, score: float) -> None:
        candidate = _cleanup_generated_text(value)
        candidate = re.sub(r"\s+", " ", candidate).strip(" -_,.;:/")
        if len(candidate) < 2 or len(candidate) > MAX_KEYWORD_HINT_CHARS:
            return
        if re.fullmatch(r"\d+", candidate):
            return
        if _is_generic_keyword(candidate):
            return
        key = candidate.lower()
        display_by_key.setdefault(key, candidate)
        scores[key] = scores.get(key, 0.0) + score

    for keyword in _normalize_response_keywords(
        request_payload.keywords,
        require_hangul=False,
    ):
        add_candidate(keyword, 8.0)

    for candidate in _keyword_hint_candidates(request_payload.title):
        add_candidate(candidate, 6.0)

    for article in prompt_articles:
        for candidate in _keyword_hint_candidates(article.title):
            add_candidate(candidate, 5.0)
        content = _limit_text(article.content or "", 900)
        for candidate in _keyword_hint_candidates(content, include_phrases=False):
            add_candidate(candidate, 1.0)

    ranked_keys = sorted(
        scores,
        key=lambda key: (-scores[key], len(display_by_key[key]), key),
    )
    return [display_by_key[key] for key in ranked_keys[:MAX_KEYWORD_HINTS]]


def _keyword_hint_candidates(
    value: str | None,
    *,
    include_phrases: bool = True,
) -> list[str]:
    tokens = _keyword_hint_tokens(value)
    candidates: list[str] = [*tokens]
    if include_phrases:
        for size in (2, 3):
            for start in range(0, max(0, len(tokens) - size + 1)):
                phrase_tokens = tokens[start : start + size]
                phrase = " ".join(phrase_tokens)
                if len(phrase) <= MAX_KEYWORD_HINT_CHARS:
                    candidates.append(phrase)
    return candidates


def _keyword_hint_tokens(value: str | None) -> list[str]:
    tokens: list[str] = []
    seen: set[str] = set()
    for raw_token in re.findall(
        r"[0-9A-Za-z가-힣]+(?:[·._-][0-9A-Za-z가-힣]+)*",
        str(value or ""),
    ):
        token = raw_token.strip("·._-")
        normalized = token.lower()
        if len(token) < 2:
            continue
        if normalized in seen:
            continue
        if normalized in GENERIC_KEYWORD_STOPWORDS:
            continue
        if re.fullmatch(r"\d+", token):
            continue
        seen.add(normalized)
        tokens.append(token)
    return tokens


def _compact_relevance_payload(
    request_payload: NewsSummaryRequest,
    prompt_articles: list[NewsSummaryArticlePayload],
) -> dict[str, object]:
    return {
        "prompt_version": NEWS_SUMMARY_PROMPT_VERSION,
        "task": "Judge whether each article can be used as evidence for this issue summary.",
        "issue": {
            "id": request_payload.issue_id,
            "type": request_payload.issue_type,
            "title": _limit_text(request_payload.title, MAX_TITLE_CHARS),
            "keywords": request_payload.keywords,
            "country": {
                "code": request_payload.country_code,
                "name": request_payload.country_name,
            },
        },
        "articles": [
            {
                "rank": index + 1,
                "id": article.id,
                "title": _limit_text(article.title, MAX_TITLE_CHARS),
                "content": _limit_text(
                    article.content or article.title,
                    MAX_RELEVANCE_ARTICLE_CONTENT_CHARS,
                ),
                "source_name": article.source_name,
                "published_at": article.published_at,
                "language": article.language,
                "category": article.category,
            }
            for index, article in enumerate(prompt_articles)
        ],
    }


def _news_summary_response_schema() -> dict[str, object]:
    return {
        "name": "news_summary_result",
        "strict": True,
        "schema": {
            "type": "object",
            "additionalProperties": False,
            "required": ["summary_ko", "background_ko", "keywords"],
            "properties": {
                "summary_ko": {
                    "type": "string",
                    "description": "카드에서 빠르게 읽을 수 있도록 압축한 한국어 요약. 2~3문장, 첫 문장은 35~45자 안팎, 나머지 문장은 가능하면 45~70자 안팎.",
                },
                "background_ko": {
                    "type": "string",
                    "description": "'내용형 소제목 - 단계명'과 쉬운 설명을 두 줄 블록으로 구성한 배경지식. 배경, 전개, 현재 상황 3단계 순서로 작성.",
                },
                "keywords": {
                    "type": "array",
                    "minItems": 3,
                    "maxItems": 7,
                    "items": {
                        "type": "string",
                        "minLength": 2,
                        "maxLength": 24,
                    },
                    "description": "3 to 7 Korean search keywords supported by the source articles, generated summary, or keyword_hints. Prefer specific noun phrases such as countries, companies, policies, events, industries, and named issues. Avoid generic standalone words.",
                },
            },
        },
    }


def _article_relevance_response_schema() -> dict[str, object]:
    return {
        "name": "news_summary_article_relevance_result",
        "strict": True,
        "schema": {
            "type": "object",
            "additionalProperties": False,
            "required": ["article_relevance_results"],
            "properties": {
                "article_relevance_results": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "additionalProperties": False,
                        "required": [
                            "article_id",
                            "decision",
                            "connection_type",
                            "confidence",
                            "reason",
                        ],
                        "properties": {
                            "article_id": {"type": "string"},
                            "decision": {
                                "type": "string",
                                "enum": ["include", "exclude", "uncertain"],
                            },
                            "connection_type": {
                                "type": "string",
                                "enum": [
                                    "same_entity",
                                    "same_event",
                                    "policy_or_regulation",
                                    "market_indicator",
                                    "direct_cause",
                                    "direct_consequence",
                                    "same_dispute_party",
                                    "background_context",
                                    "none",
                                ],
                            },
                            "confidence": {
                                "type": "number",
                                "minimum": 0,
                                "maximum": 1,
                            },
                            "reason": {"type": "string"},
                        },
                    },
                },
            },
        },
    }


def _select_relevance_candidate_articles(
    articles: list[NewsSummaryArticlePayload],
) -> list[NewsSummaryArticlePayload]:
    with_content = [
        article
        for article in articles
        if (article.content and article.content.strip()) or article.title
    ]
    return with_content[:_max_relevance_candidate_articles()]


def _filter_relevant_prompt_articles(
    request_payload: NewsSummaryRequest,
    candidate_articles: list[NewsSummaryArticlePayload],
    trace_id: str | None = None,
    metrics: NewsSummaryGenerationMetrics | None = None,
) -> tuple[list[NewsSummaryArticlePayload], list[str]]:
    if not candidate_articles:
        raise NewsSummaryServiceError("No prompt articles are available.")

    if not settings.news_summary_relevance_llm_enabled:
        return _select_deterministic_prompt_articles(
            request_payload,
            candidate_articles,
            trace_id=trace_id,
            metrics=metrics,
        )

    warnings = ["article_relevance_llm_checked"]
    relevant_candidates: list[RelevantArticleCandidate] = []
    checked_count = 0
    rejected_checked_count = 0
    uncertain_reviewed_count = 0

    for batch_articles in _chunk_articles(
        candidate_articles,
        _max_relevance_batch_articles(),
    ):
        decisions = _request_article_relevance_decisions(
            request_payload,
            batch_articles,
            trace_id=trace_id,
            metrics=metrics,
        )
        uncertain_decisions = [
            decision for decision in decisions if decision.decision == "uncertain"
        ]
        if uncertain_decisions:
            review_articles = [
                article
                for article in batch_articles
                if article.id in {decision.article_id for decision in uncertain_decisions}
            ]
            reviewed_decisions = _request_article_relevance_decisions(
                request_payload,
                review_articles,
                trace_id=trace_id,
                final_review=True,
                metrics=metrics,
            )
            review_by_id = {
                decision.article_id: decision for decision in reviewed_decisions
            }
            decisions = [
                review_by_id.get(decision.article_id, decision)
                if decision.decision == "uncertain"
                else decision
                for decision in decisions
            ]
            uncertain_reviewed_count += len(uncertain_decisions)

        checked_count += len(batch_articles)
        decision_by_id = {decision.article_id: decision for decision in decisions}
        for article in batch_articles:
            decision = decision_by_id.get(article.id)
            if decision is None or decision.decision != "include":
                rejected_checked_count += 1
                continue
            relevant_candidates.append(
                RelevantArticleCandidate(
                    article=article,
                    confidence=decision.confidence,
                    connection_type=decision.connection_type,
                    reason=decision.reason,
                )
            )

        if len(relevant_candidates) >= _target_relevance_candidate_count(
            request_payload.issue_type
        ):
            break

    if not relevant_candidates:
        raise NewsSummaryServiceError(
            "LLM relevance validation rejected all source articles."
        )

    if rejected_checked_count > 0:
        warnings.append("irrelevant_articles_removed")
    if uncertain_reviewed_count > 0:
        warnings.append("uncertain_articles_reviewed")
    if checked_count < len(candidate_articles):
        warnings.append("relevance_scan_stopped_after_target")

    relevant_candidates, vector_selection_applied = _apply_vector_selection_scores(
        request_payload,
        relevant_candidates,
        metrics=metrics,
    )
    if vector_selection_applied:
        warnings.append("vector_selection_applied")

    selected_candidates = _select_diverse_relevant_articles(
        relevant_candidates,
        issue_type=request_payload.issue_type,
    )
    if len(selected_candidates) < len(relevant_candidates):
        warnings.append("summary_article_limit_applied")

    summary_articles = [
        candidate.article.model_copy(
            update={
                "content": _extract_issue_relevant_snippet(
                    request_payload,
                    candidate.article,
                )
            }
        )
        for candidate in selected_candidates
    ]

    logger.info(
        "[summary][%s] relevance_validation_done issue_id=%s candidates=%s checked=%s relevant=%s selected=%s rejected_checked=%s reviewed_uncertain=%s",
        trace_id or "-",
        request_payload.issue_id,
        len(candidate_articles),
        checked_count,
        len(relevant_candidates),
        len(summary_articles),
        rejected_checked_count,
        uncertain_reviewed_count,
    )
    return summary_articles, warnings


def _select_deterministic_prompt_articles(
    request_payload: NewsSummaryRequest,
    candidate_articles: list[NewsSummaryArticlePayload],
    trace_id: str | None = None,
    metrics: NewsSummaryGenerationMetrics | None = None,
) -> tuple[list[NewsSummaryArticlePayload], list[str]]:
    warnings = ["article_relevance_deterministic"]
    scored_candidates = [
        RelevantArticleCandidate(
            article=article,
            confidence=_deterministic_relevance_score(
                request_payload,
                article,
                rank=index,
            ),
            connection_type="lexical_or_rank",
            reason="deterministic preselection",
        )
        for index, article in enumerate(candidate_articles)
    ]
    relevant_candidates = [
        candidate
        for candidate in scored_candidates
        if candidate.confidence >= DETERMINISTIC_RELEVANCE_MIN_SCORE
    ]
    if relevant_candidates:
        if len(relevant_candidates) < len(scored_candidates):
            warnings.append("irrelevant_articles_removed")
        relevant_candidates = _backfill_minimum_prompt_candidates(
            relevant_candidates,
            scored_candidates,
            warnings,
            request_payload.issue_type,
        )
    else:
        relevant_candidates = scored_candidates[
            : _target_relevance_candidate_count(request_payload.issue_type)
        ]
        warnings.append("deterministic_relevance_fallback")

    relevant_candidates, vector_selection_applied = _apply_vector_selection_scores(
        request_payload,
        relevant_candidates,
        metrics=metrics,
    )
    if vector_selection_applied:
        warnings.append("vector_selection_applied")

    selected_candidates = _select_diverse_relevant_articles(
        relevant_candidates,
        issue_type=request_payload.issue_type,
    )
    if len(selected_candidates) < len(relevant_candidates):
        warnings.append("summary_article_limit_applied")

    summary_articles = [
        candidate.article.model_copy(
            update={
                "content": _extract_issue_relevant_snippet(
                    request_payload,
                    candidate.article,
                )
            }
        )
        for candidate in selected_candidates
    ]
    logger.info(
        "[summary][%s] deterministic_relevance_done issue_id=%s candidates=%s relevant=%s selected=%s",
        trace_id or "-",
        request_payload.issue_id,
        len(candidate_articles),
        len(relevant_candidates),
        len(summary_articles),
    )
    return summary_articles, warnings


def _backfill_minimum_prompt_candidates(
    relevant_candidates: list[RelevantArticleCandidate],
    scored_candidates: list[RelevantArticleCandidate],
    warnings: list[str],
    issue_type: IssueType = "ROOT",
) -> list[RelevantArticleCandidate]:
    minimum_articles = min(
        _min_summary_articles_for_prompt(issue_type),
        _max_summary_articles_for_prompt(issue_type),
    )
    if len(relevant_candidates) >= minimum_articles:
        return relevant_candidates

    selected_ids = {candidate.article.id for candidate in relevant_candidates}
    backfilled_candidates = list(relevant_candidates)
    for candidate in scored_candidates:
        if len(backfilled_candidates) >= minimum_articles:
            break
        if candidate.article.id in selected_ids:
            continue
        if candidate.confidence < DETERMINISTIC_RELEVANCE_FALLBACK_MIN_SCORE:
            continue
        selected_ids.add(candidate.article.id)
        backfilled_candidates.append(
            RelevantArticleCandidate(
                article=candidate.article,
                confidence=candidate.confidence,
                connection_type="ranked_fallback",
                reason="ranked source article backfill",
            )
        )

    if len(backfilled_candidates) > len(relevant_candidates):
        warnings.append("summary_candidate_minimum_fallback")

    return backfilled_candidates


def _max_relevance_candidate_articles() -> int:
    max_articles = _positive_int_setting(
        settings.news_summary_relevance_max_candidate_articles,
        MAX_RELEVANCE_CANDIDATE_ARTICLES,
    )
    if _vector_expansion_enabled():
        return max_articles + _max_vector_expansion_articles()
    return max_articles


def _min_summary_articles_for_prompt(issue_type: IssueType | None = None) -> int:
    if issue_type == "SUB":
        return MIN_SUB_SUMMARY_ARTICLES_FOR_PROMPT
    return MIN_ROOT_SUMMARY_ARTICLES_FOR_PROMPT


def _max_relevance_batch_articles() -> int:
    return _positive_int_setting(
        settings.news_summary_relevance_batch_articles,
        MAX_RELEVANCE_BATCH_ARTICLES,
    )


def _max_summary_articles_for_prompt(issue_type: IssueType | None = None) -> int:
    if _vector_selection_enabled():
        if issue_type == "SUB":
            return _positive_int_setting(
                settings.news_summary_sub_max_articles,
                VECTOR_SELECTION_SUB_MAX_ARTICLES,
            )
        return _positive_int_setting(
            settings.news_summary_root_max_articles,
            VECTOR_SELECTION_ROOT_MAX_ARTICLES,
        )
    return _positive_int_setting(
        settings.news_summary_max_articles_for_prompt,
        MAX_SUMMARY_ARTICLES_FOR_PROMPT,
    )


def _target_relevance_candidate_count(issue_type: IssueType | None = None) -> int:
    if _vector_selection_enabled():
        return max(
            _max_summary_articles_for_prompt(issue_type),
            _max_vector_candidate_limit(),
        )
    return _max_summary_articles_for_prompt(issue_type)


def _max_vector_candidate_limit() -> int:
    return _positive_int_setting(
        settings.news_summary_vector_candidate_limit,
        VECTOR_SELECTION_CANDIDATE_LIMIT,
    )


def _max_vector_expansion_articles() -> int:
    return _positive_int_setting(
        getattr(settings, "news_summary_vector_expansion_limit", 0),
        0,
    )


def _positive_int_setting(value: object, fallback: int) -> int:
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        parsed = fallback
    return max(1, parsed)


def _vector_selection_enabled() -> bool:
    return bool(getattr(settings, "news_summary_vector_selection_enabled", False))


def _vector_expansion_enabled() -> bool:
    return bool(getattr(settings, "news_summary_vector_expansion_enabled", False))


def _request_article_relevance_decisions(
    request_payload: NewsSummaryRequest,
    prompt_articles: list[NewsSummaryArticlePayload],
    trace_id: str | None = None,
    final_review: bool = False,
    metrics: NewsSummaryGenerationMetrics | None = None,
) -> list[ArticleRelevanceResult]:
    try:
        if metrics is not None:
            metrics.llm_call_count += 1
        response_payload = (
            _request_article_relevance_review_completion(
                request_payload,
                prompt_articles,
                trace_id=trace_id,
            )
            if final_review
            else _request_article_relevance_completion(
                request_payload,
                prompt_articles,
                trace_id=trace_id,
            )
        )
        content = _extract_message_content(response_payload)
        return _parse_article_relevance_json(
            content,
            allowed_article_ids=[article.id for article in prompt_articles],
            force_final_decision=final_review,
        )
    except NewsSummaryServiceError as exc:
        logger.warning(
            "[summary][%s] relevance_validation_failed issue_id=%s reason=%s",
            trace_id or "-",
            request_payload.issue_id,
            str(exc),
        )
        raise


def _select_diverse_relevant_articles(
    candidates: list[RelevantArticleCandidate],
    issue_type: IssueType = "ROOT",
) -> list[RelevantArticleCandidate]:
    max_articles = _max_summary_articles_for_prompt(issue_type)
    if len(candidates) <= max_articles:
        return candidates

    selected: list[RelevantArticleCandidate] = []
    remaining = candidates[:]
    token_cache = {
        candidate.article.id: _article_similarity_tokens(candidate.article)
        for candidate in candidates
    }
    while remaining and len(selected) < max_articles:
        best_candidate = max(
            remaining,
            key=lambda candidate: _mmr_score(candidate, selected, token_cache),
        )
        selected.append(best_candidate)
        remaining.remove(best_candidate)
    return selected


def _mmr_score(
    candidate: RelevantArticleCandidate,
    selected: list[RelevantArticleCandidate],
    token_cache: dict[str, set[str]],
) -> float:
    relevance_score = max(0.0, min(candidate.confidence, 1.0))
    if not selected:
        return relevance_score

    candidate_tokens = token_cache.get(candidate.article.id, set())
    similarity_penalty = max(
        _jaccard_similarity(
            candidate_tokens,
            token_cache.get(selected_candidate.article.id, set()),
        )
        for selected_candidate in selected
    )
    lambda_ = _vector_mmr_lambda() if _vector_selection_enabled() else 0.72
    return lambda_ * relevance_score - (1 - lambda_) * similarity_penalty


def _vector_mmr_lambda() -> float:
    try:
        value = float(settings.news_summary_vector_mmr_lambda)
    except (TypeError, ValueError):
        value = VECTOR_SELECTION_MMR_LAMBDA
    return max(0.0, min(value, 1.0))


def _apply_vector_selection_scores(
    request_payload: NewsSummaryRequest,
    candidates: list[RelevantArticleCandidate],
    metrics: NewsSummaryGenerationMetrics | None = None,
) -> tuple[list[RelevantArticleCandidate], bool]:
    vector_enabled = _vector_selection_enabled()
    if metrics is not None:
        metrics.vector_selection_enabled = vector_enabled

    if not candidates or not vector_enabled:
        return candidates, False

    vector_eligible_count = sum(
        1
        for candidate in candidates
        if _normalized_vector_similarity(candidate.article) is not None
    )
    if metrics is not None:
        metrics.vector_eligible_count = max(
            metrics.vector_eligible_count,
            vector_eligible_count,
        )

    minimum_vector_articles = min(
        len(candidates),
        _max_summary_articles_for_prompt(request_payload.issue_type),
    )
    minimum_vector_articles = max(1, (minimum_vector_articles + 1) // 2)
    if vector_eligible_count < minimum_vector_articles:
        if metrics is not None:
            metrics.vector_fallback_to_deterministic = True
        return candidates, False

    scored_candidates = []
    for index, candidate in enumerate(candidates):
        if _should_skip_vector_expansion_candidate(request_payload, candidate.article):
            continue
        scored_candidates.append(
            RelevantArticleCandidate(
                article=candidate.article,
                confidence=_vector_hybrid_score(
                    request_payload,
                    candidate,
                    rank=index,
                ),
                connection_type=(
                    candidate.connection_type
                    if "vector" in candidate.connection_type
                    else f"{candidate.connection_type}+vector"
                ),
                reason="vector hybrid source article selection",
            )
        )
    if not scored_candidates:
        if metrics is not None:
            metrics.vector_fallback_to_deterministic = True
        return candidates, False

    scored_candidates.sort(key=lambda candidate: candidate.confidence, reverse=True)
    if _vector_selection_reduces_anchor_coverage(
        request_payload,
        candidates,
        scored_candidates,
    ):
        if metrics is not None:
            metrics.vector_fallback_to_deterministic = True
        return candidates, False
    if _vector_selection_promotes_weak_issue_match(
        request_payload,
        candidates,
        scored_candidates,
    ):
        if metrics is not None:
            metrics.vector_fallback_to_deterministic = True
        return candidates, False

    if metrics is not None:
        metrics.vector_selection_applied = True
    return scored_candidates[:_max_vector_candidate_limit()], True


def _vector_hybrid_score(
    request_payload: NewsSummaryRequest,
    candidate: RelevantArticleCandidate,
    rank: int,
) -> float:
    anchor_tokens = _issue_anchor_tokens(request_payload)
    if (
        _is_vector_expansion_candidate(candidate.article)
        and anchor_tokens
        and not _has_vector_expansion_anchor_match(
            request_payload,
            candidate.article,
            anchor_tokens,
        )
    ):
        return 0.0

    semantic_score = _normalized_vector_similarity(candidate.article)
    if semantic_score is None:
        semantic_score = 0.0

    rank_score = _cluster_or_rank_score(candidate.article, rank)
    keyword_score = _keyword_overlap_score(request_payload, candidate.article)
    recency_score = _article_recency_score(candidate.article)
    return max(
        0.0,
        min(
            1.0,
            VECTOR_SELECTION_SIMILARITY_WEIGHT * semantic_score
            + VECTOR_SELECTION_RANK_WEIGHT * rank_score
            + VECTOR_SELECTION_KEYWORD_WEIGHT * keyword_score
            + VECTOR_SELECTION_RECENCY_WEIGHT * recency_score,
        ),
    )


def _normalized_vector_similarity(
    article: NewsSummaryArticlePayload,
) -> float | None:
    value = article.vector_similarity
    if value is None:
        return None
    return max(0.0, min(float(value), 1.0))


def _is_vector_expansion_candidate(article: NewsSummaryArticlePayload) -> bool:
    return article.cluster_score == 0


def _should_skip_vector_expansion_candidate(
    request_payload: NewsSummaryRequest,
    article: NewsSummaryArticlePayload,
) -> bool:
    anchor_tokens = _issue_anchor_tokens(request_payload)
    return (
        _is_vector_expansion_candidate(article)
        and bool(anchor_tokens)
        and not _has_vector_expansion_anchor_match(
            request_payload,
            article,
            anchor_tokens,
        )
    )


def _has_vector_expansion_anchor_match(
    request_payload: NewsSummaryRequest,
    article: NewsSummaryArticlePayload,
    anchor_tokens: set[str],
) -> bool:
    minimum_overlap = 2 if len(anchor_tokens) >= 3 else 1
    article_tokens = _article_similarity_tokens(article)
    return len(anchor_tokens & article_tokens) >= minimum_overlap


def _cluster_or_rank_score(
    article: NewsSummaryArticlePayload,
    rank: int,
) -> float:
    if article.cluster_score is not None:
        return max(0.0, min(float(article.cluster_score), 1.0))
    return 1.0 / (rank + 1)


def _keyword_overlap_score(
    request_payload: NewsSummaryRequest,
    article: NewsSummaryArticlePayload,
) -> float:
    issue_tokens = _issue_similarity_tokens(request_payload)
    keyword_tokens = _text_similarity_tokens(" ".join(request_payload.keywords))
    title_tokens = _text_similarity_tokens(article.title)
    article_tokens = _article_similarity_tokens(article)
    target_tokens = issue_tokens | keyword_tokens
    if not target_tokens or not article_tokens:
        return 0.0

    denominator = min(len(target_tokens), 6)
    title_overlap = len(target_tokens & title_tokens)
    keyword_overlap = len(keyword_tokens & article_tokens)
    article_overlap = len(target_tokens & article_tokens)
    token_score = (
        0.55 * min(title_overlap / denominator, 1.0)
        + 0.30 * min(keyword_overlap / max(1, min(len(keyword_tokens), 4)), 1.0)
        + 0.15 * min(article_overlap / denominator, 1.0)
    )
    phrase_score = _keyword_phrase_match_score(request_payload, article)
    return max(0.0, min(0.75 * token_score + 0.25 * phrase_score, 1.0))


def _keyword_phrase_match_score(
    request_payload: NewsSummaryRequest,
    article: NewsSummaryArticlePayload,
) -> float:
    keywords = [
        keyword.strip().lower()
        for keyword in request_payload.keywords
        if keyword and keyword.strip()
    ]
    if not keywords:
        return 0.0

    title = str(article.title or "").lower()
    content = str(article.content or "").lower()
    matched_score = 0.0
    max_score = min(len(keywords), 4)
    for keyword in keywords[:4]:
        if keyword in title:
            matched_score += 1.0
        elif keyword in content:
            matched_score += 0.55
    return max(0.0, min(matched_score / max_score, 1.0))


def _vector_selection_reduces_anchor_coverage(
    request_payload: NewsSummaryRequest,
    original_candidates: list[RelevantArticleCandidate],
    vector_candidates: list[RelevantArticleCandidate],
) -> bool:
    anchor_tokens = _issue_anchor_tokens(request_payload)
    if not anchor_tokens:
        return False

    baseline_selected = _select_diverse_relevant_articles(
        original_candidates,
        issue_type=request_payload.issue_type,
    )
    vector_selected = _select_diverse_relevant_articles(
        vector_candidates,
        issue_type=request_payload.issue_type,
    )
    baseline_anchor_count = _strong_anchor_match_count(
        request_payload,
        baseline_selected,
        anchor_tokens,
    )
    vector_anchor_count = _strong_anchor_match_count(
        request_payload,
        vector_selected,
        anchor_tokens,
    )
    return vector_anchor_count < baseline_anchor_count


def _vector_selection_promotes_weak_issue_match(
    request_payload: NewsSummaryRequest,
    original_candidates: list[RelevantArticleCandidate],
    vector_candidates: list[RelevantArticleCandidate],
) -> bool:
    baseline_selected = _select_diverse_relevant_articles(
        original_candidates,
        issue_type=request_payload.issue_type,
    )
    vector_selected = _select_diverse_relevant_articles(
        vector_candidates,
        issue_type=request_payload.issue_type,
    )
    baseline_ids = {candidate.article.id for candidate in baseline_selected}
    vector_ids = {candidate.article.id for candidate in vector_selected}
    added_candidates = [
        candidate
        for candidate in vector_selected
        if candidate.article.id not in baseline_ids
    ]
    if not added_candidates:
        return False

    weak_added_candidates = [
        candidate
        for candidate in added_candidates
        if not _has_minimum_issue_match(request_payload, candidate.article)
    ]
    if not weak_added_candidates:
        return False

    baseline_score = _selected_issue_match_score(request_payload, baseline_selected)
    vector_score = _selected_issue_match_score(request_payload, vector_selected)
    if vector_score > baseline_score + 0.02:
        return False
    return vector_ids != baseline_ids


def _has_minimum_issue_match(
    request_payload: NewsSummaryRequest,
    article: NewsSummaryArticlePayload,
) -> bool:
    if _has_strong_anchor_match(request_payload, article):
        return True
    return _keyword_overlap_score(request_payload, article) >= 0.15


def _selected_issue_match_score(
    request_payload: NewsSummaryRequest,
    candidates: list[RelevantArticleCandidate],
) -> float:
    if not candidates:
        return 0.0
    return sum(
        _article_issue_match_score(request_payload, candidate.article)
        for candidate in candidates
    ) / len(candidates)


def _article_issue_match_score(
    request_payload: NewsSummaryRequest,
    article: NewsSummaryArticlePayload,
) -> float:
    anchor_bonus = 0.15 if _has_strong_anchor_match(request_payload, article) else 0.0
    return max(
        0.0,
        min(
            1.0,
            _keyword_overlap_score(request_payload, article) + anchor_bonus,
        ),
    )


def _strong_anchor_match_count(
    request_payload: NewsSummaryRequest,
    candidates: list[RelevantArticleCandidate],
    anchor_tokens: set[str],
) -> int:
    return sum(
        1
        for candidate in candidates
        if _has_strong_anchor_match(request_payload, candidate.article, anchor_tokens)
    )


def _has_strong_anchor_match(
    request_payload: NewsSummaryRequest,
    article: NewsSummaryArticlePayload,
    anchor_tokens: set[str] | None = None,
) -> bool:
    resolved_anchor_tokens = anchor_tokens or _issue_anchor_tokens(request_payload)
    if not resolved_anchor_tokens:
        return False

    article_tokens = _article_similarity_tokens(article)
    return bool(resolved_anchor_tokens & article_tokens)


def _issue_anchor_tokens(request_payload: NewsSummaryRequest) -> set[str]:
    return {
        token
        for token in _issue_similarity_tokens(request_payload)
        if token not in ISSUE_ANCHOR_STOPWORDS
    }


def _article_recency_score(article: NewsSummaryArticlePayload) -> float:
    published_at = _parse_article_datetime(article.published_at)
    if published_at is None:
        return 0.4
    now = datetime.now(timezone.utc)
    if published_at.tzinfo is None:
        published_at = published_at.replace(tzinfo=timezone.utc)
    age_hours = max(
        0.0,
        (now - published_at.astimezone(timezone.utc)).total_seconds() / 3600,
    )
    if age_hours <= 24:
        return 1.0
    if age_hours <= 72:
        return 0.75
    if age_hours <= 168:
        return 0.55
    if age_hours <= 720:
        return 0.35
    return 0.2


def _parse_article_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def _article_similarity_tokens(article: NewsSummaryArticlePayload) -> set[str]:
    return _text_similarity_tokens(f"{article.title} {article.content or ''}")


def _issue_similarity_tokens(request_payload: NewsSummaryRequest) -> set[str]:
    return _text_similarity_tokens(
        " ".join(
            [
                request_payload.title,
                " ".join(request_payload.keywords),
            ]
        )
    )


def _text_similarity_tokens(value: str) -> set[str]:
    return {
        token
        for token in re.findall(r"[0-9a-zA-Z가-힣]{2,}", str(value or "").lower())
        if token not in SIMILARITY_STOPWORDS
    }


def _deterministic_relevance_score(
    request_payload: NewsSummaryRequest,
    article: NewsSummaryArticlePayload,
    rank: int,
) -> float:
    issue_tokens = _issue_similarity_tokens(request_payload)
    article_tokens = _article_similarity_tokens(article)
    title_tokens = _text_similarity_tokens(article.title)
    keyword_tokens = _text_similarity_tokens(" ".join(request_payload.keywords))
    overlap = len(issue_tokens & article_tokens)
    keyword_overlap = len(keyword_tokens & article_tokens)
    title_overlap = len(issue_tokens & title_tokens)
    rank_score = 1.0 / (rank + 1)

    if overlap == 0 and keyword_overlap == 0:
        return 0.18 * rank_score

    return min(
        1.0,
        0.48
        + 0.08 * min(overlap, 5)
        + 0.08 * min(keyword_overlap, 3)
        + 0.05 * min(title_overlap, 3)
        + 0.08 * rank_score,
    )


def _jaccard_similarity(left: set[str], right: set[str]) -> float:
    if not left or not right:
        return 0.0
    return len(left & right) / len(left | right)


def _extract_issue_relevant_snippet(
    request_payload: NewsSummaryRequest,
    article: NewsSummaryArticlePayload,
) -> str:
    content = article.content or article.title
    issue_tokens = _article_similarity_tokens(
        NewsSummaryArticlePayload(
            id="issue",
            title=request_payload.title,
            content=" ".join(request_payload.keywords),
        )
    )
    sentences = _split_sentences(content)
    if not sentences:
        return _limit_text(content, MAX_SUMMARY_SNIPPET_CHARS)

    ranked_sentences = sorted(
        sentences,
        key=lambda sentence: (
            _snippet_overlap_score(sentence, issue_tokens),
            len(sentence),
        ),
        reverse=True,
    )
    selected_sentences: list[str] = []
    for sentence in ranked_sentences:
        normalized = _cleanup_generated_text(sentence)
        if not normalized:
            continue
        if normalized in selected_sentences:
            continue
        selected_sentences.append(normalized)
        if len(" ".join(selected_sentences)) >= MAX_SUMMARY_SNIPPET_CHARS:
            break
        if len(selected_sentences) >= 4:
            break

    if not selected_sentences:
        selected_sentences = [_cleanup_generated_text(sentence) for sentence in sentences[:3]]

    snippet = " ".join(selected_sentences)
    return _limit_text(snippet or article.title, MAX_SUMMARY_SNIPPET_CHARS)


def _snippet_overlap_score(sentence: str, issue_tokens: set[str]) -> int:
    sentence_tokens = _text_similarity_tokens(sentence)
    return len(sentence_tokens & issue_tokens)


def _chunk_articles(
    articles: list[NewsSummaryArticlePayload],
    size: int,
) -> list[list[NewsSummaryArticlePayload]]:
    return [articles[index : index + size] for index in range(0, len(articles), size)]


def _parse_article_relevance_json(
    content: str,
    allowed_article_ids: list[str],
    force_final_decision: bool = False,
) -> list[ArticleRelevanceResult]:
    try:
        parsed = json.loads(_cleanup_json_text(content))
    except json.JSONDecodeError as exc:
        raise NewsSummaryServiceError("Invalid article relevance JSON response.") from exc

    if not isinstance(parsed, dict):
        raise NewsSummaryServiceError("Invalid article relevance JSON response.")

    raw_results = parsed.get("article_relevance_results")
    if not isinstance(raw_results, list):
        raise NewsSummaryServiceError(
            "Article relevance response is missing article_relevance_results."
        )

    allowed_id_set = set(allowed_article_ids)
    results: list[ArticleRelevanceResult] = []
    seen: set[str] = set()
    for raw_result in raw_results:
        if not isinstance(raw_result, dict):
            continue
        article_id = str(raw_result.get("article_id") or "").strip()
        if article_id not in allowed_id_set or article_id in seen:
            continue
        seen.add(article_id)

        decision = str(raw_result.get("decision") or "").strip().lower()
        if decision not in {"include", "exclude", "uncertain"}:
            decision = "exclude"
        if force_final_decision and decision == "uncertain":
            decision = "exclude"

        connection_type = str(raw_result.get("connection_type") or "none").strip()
        confidence = _normalize_confidence(raw_result.get("confidence"))
        reason = _limit_text(str(raw_result.get("reason") or ""), 220)
        results.append(
            ArticleRelevanceResult(
                article_id=article_id,
                decision=decision,  # type: ignore[arg-type]
                connection_type=connection_type or "none",
                confidence=confidence,
                reason=reason,
            )
        )

    return results


def _normalize_confidence(value: object) -> float:
    try:
        confidence = float(value)
    except (TypeError, ValueError):
        return 0.0
    return max(0.0, min(confidence, 1.0))


def _extract_message_content(response_payload: dict[str, object]) -> str:
    choices = response_payload.get("choices")
    if not isinstance(choices, list) or not choices:
        raise NewsSummaryServiceError("LLM response does not contain choices.")

    first_choice = choices[0]
    if not isinstance(first_choice, dict):
        raise NewsSummaryServiceError("LLM response choice is invalid.")

    message = first_choice.get("message")
    if not isinstance(message, dict):
        raise NewsSummaryServiceError("LLM response message is invalid.")

    refusal = message.get("refusal")
    if isinstance(refusal, str) and refusal.strip():
        raise NewsSummaryServiceError(f"LLM refusal: {refusal.strip()}")

    content = message.get("content")
    if isinstance(content, str) and content.strip():
        return content

    if isinstance(content, list):
        collected_parts: list[str] = []
        for item in content:
            if isinstance(item, dict) and isinstance(item.get("text"), str):
                collected_parts.append(item["text"])
        if collected_parts:
            return "".join(collected_parts)

    raise NewsSummaryServiceError("LLM response content is empty.")


def _cleanup_json_text(content: str) -> str:
    normalized = content.strip()
    if normalized.startswith("```"):
        normalized = normalized.strip("`")
        if normalized.lower().startswith("json"):
            normalized = normalized[4:]
    return normalized.strip()


def _cleanup_generated_text(
    value: str,
    preserve_line_breaks: bool = False,
) -> str:
    normalized = str(value or "").strip()
    if normalized.startswith("```"):
        normalized = normalized.strip("`")
        if normalized.lower().startswith("text"):
            normalized = normalized[4:]
    normalized = normalized.strip().strip('"').strip("'")
    if preserve_line_breaks:
        normalized = normalized.replace("\r\n", "\n").replace("\r", "\n")
        lines = [
            re.sub(r"[ \t]+", " ", line).strip()
            for line in normalized.split("\n")
        ]
        normalized = "\n".join(line for line in lines if line)
    else:
        normalized = re.sub(r"\s+", " ", normalized)
    normalized = re.sub(r"^(summary_ko|background_ko|요약|배경)\s*[:：]\s*", "", normalized)
    return normalized.strip()


def _parse_summary_json(
    content: str,
    request_payload: NewsSummaryRequest | None = None,
) -> tuple[str, str, list[str]]:
    try:
        parsed = json.loads(_cleanup_json_text(content))
    except json.JSONDecodeError as exc:
        raise NewsSummaryServiceError("Invalid LLM JSON response.") from exc

    if not isinstance(parsed, dict):
        raise NewsSummaryServiceError("Invalid LLM JSON response.")

    summary_text = _cleanup_generated_text(parsed.get("summary_ko", ""))
    background_text = _cleanup_generated_text(
        parsed.get("background_ko", ""),
        preserve_line_breaks=True,
    )
    if not summary_text or not background_text:
        raise NewsSummaryServiceError("LLM JSON response is missing summary fields.")
    keywords = _normalize_response_keywords(parsed.get("keywords"))
    if request_payload is not None:
        keywords = _refine_response_keywords(
            keywords,
            request_payload,
            summary_text,
            background_text,
        )
    return summary_text, background_text, keywords


def _refine_response_keywords(
    keywords: list[str],
    request_payload: NewsSummaryRequest,
    summary_text: str,
    background_text: str,
) -> list[str]:
    keyword_hints = _build_keyword_hints(request_payload, request_payload.articles)
    llm_grounding_tokens = _keyword_grounding_tokens(
        request_payload,
        summary_text,
        background_text,
        include_keyword_hints=False,
    )
    supplement_grounding_tokens = _keyword_grounding_tokens(
        request_payload,
        summary_text,
        background_text,
        keyword_hints=keyword_hints,
        include_keyword_hints=True,
    )
    refined: list[str] = []
    seen: set[str] = set()

    for keyword in keywords:
        normalized_key = keyword.lower()
        if normalized_key in seen:
            continue
        if _is_generic_keyword(keyword):
            continue
        if not _has_keyword_grounding(keyword, llm_grounding_tokens):
            continue
        seen.add(normalized_key)
        refined.append(keyword)
        if len(refined) >= 7:
            return refined

    supplements = [
        *keyword_hints,
        *_fallback_response_keywords(request_payload),
    ]
    for keyword in _normalize_response_keywords(supplements):
        normalized_key = keyword.lower()
        if normalized_key in seen:
            continue
        if _is_generic_keyword(keyword):
            continue
        if not _has_keyword_grounding(keyword, supplement_grounding_tokens):
            continue
        seen.add(normalized_key)
        refined.append(keyword)
        if len(refined) >= 7:
            break

    if len(refined) < 3:
        for keyword in _normalize_response_keywords(supplements):
            normalized_key = keyword.lower()
            if normalized_key in seen:
                continue
            if _is_generic_keyword(keyword):
                continue
            seen.add(normalized_key)
            refined.append(keyword)
            if len(refined) >= 3:
                break

    return refined


def _normalize_response_keywords(
    value: object,
    *,
    require_hangul: bool = True,
) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        items: list[object] = value.split(",")
    elif isinstance(value, list):
        items = value
    else:
        return []

    normalized: list[str] = []
    seen: set[str] = set()
    for item in items:
        text = _cleanup_generated_text(str(item))
        text = re.sub(r"\s+", " ", text).strip(" -_,.;:/")
        if len(text) < 2:
            continue
        if require_hangul and not _is_korean_keyword_text(text):
            continue
        text = _limit_text(text, 24)
        key = text.lower()
        if key in seen:
            continue
        seen.add(key)
        normalized.append(text)
        if len(normalized) >= 7:
            break
    return normalized


def _is_generic_keyword(value: str) -> bool:
    tokens = _text_similarity_tokens(value)
    if not tokens:
        return True
    return all(token in GENERIC_KEYWORD_STOPWORDS for token in tokens)


def _has_keyword_grounding(value: str, grounding_tokens: set[str]) -> bool:
    tokens = _text_similarity_tokens(value)
    if not tokens:
        return False
    overlap = len(tokens & grounding_tokens)
    if len(tokens) == 1:
        return overlap == 1
    return overlap >= max(1, (len(tokens) + 1) // 2)


def _keyword_grounding_tokens(
    request_payload: NewsSummaryRequest,
    summary_text: str,
    background_text: str,
    keyword_hints: list[str] | None = None,
    *,
    include_keyword_hints: bool = False,
) -> set[str]:
    article_text = " ".join(
        f"{article.title} {article.content or ''}"
        for article in request_payload.articles
    )
    return _text_similarity_tokens(
        " ".join(
            [
                request_payload.title,
                " ".join(request_payload.keywords),
                summary_text,
                background_text,
                " ".join(keyword_hints or []) if include_keyword_hints else "",
                article_text,
            ]
        )
    )


def _fallback_response_keywords(request_payload: NewsSummaryRequest) -> list[str]:
    keywords = _normalize_response_keywords(request_payload.keywords)
    if len(keywords) >= 3:
        return keywords[:7]

    title_keywords = _normalize_response_keywords(
        re.findall(r"[\w][\w ._-]{1,23}", request_payload.title)
    )
    return list(dict.fromkeys([*keywords, *title_keywords]))[:7]


def _repair_generated_summary(
    request_payload: NewsSummaryRequest,
    raw_output: str,
    summary_text: str,
    background_text: str,
    reason: str,
    trace_id: str | None = None,
    metrics: NewsSummaryGenerationMetrics | None = None,
) -> tuple[str, str] | None:
    try:
        if metrics is not None:
            metrics.repair_call_count += 1
            metrics.llm_call_count += 1
        response_payload = _request_repair_completion(
            request_payload,
            raw_output=raw_output,
            summary_text=summary_text,
            background_text=background_text,
            reason=reason,
            trace_id=trace_id,
        )
        summary_text, background_text, _ = _parse_summary_json(
            _extract_message_content(response_payload)
        )
        return summary_text, background_text
    except NewsSummaryServiceError as exc:
        logger.warning(
            "[summary][%s] repair_failed issue_id=%s reason=%s error=%s",
            trace_id or "-",
            request_payload.issue_id,
            reason,
            str(exc),
        )
        return None


def _normalize_generated_output(
    request_payload: NewsSummaryRequest,
    summary_text: str,
    background_text: str,
) -> tuple[str, str, list[str]]:
    warnings: list[str] = []
    summary_text = _normalize_summary_text(summary_text)
    if _contains_forbidden_system_phrase(summary_text):
        cleaned_summary = _remove_forbidden_sentences(summary_text)
        if cleaned_summary != summary_text:
            summary_text = cleaned_summary
            warnings.append("forbidden_system_phrase_removed")

    normalized_background = _normalize_background_ko(background_text, request_payload)
    if normalized_background and normalized_background != background_text:
        background_text = normalized_background
        warnings.append("background_format_normalized")

    if _contains_forbidden_system_phrase(background_text):
        cleaned_background = _remove_forbidden_background_sentences(
            background_text,
            request_payload,
        )
        if cleaned_background != background_text:
            background_text = cleaned_background
            warnings.append("forbidden_system_phrase_removed")

    return summary_text, background_text, warnings


def _normalize_summary_text(value: str) -> str:
    normalized = _cleanup_generated_text(value)
    sentences = _split_sentences(normalized)
    if len(sentences) > 3:
        normalized = " ".join(sentences[:3])
    return normalized.strip()


def _normalize_background_ko(
    value: str,
    request_payload: NewsSummaryRequest,
) -> str | None:
    blocks = _parse_background_blocks(value, request_payload)
    if not blocks:
        return None
    return _render_background_blocks(blocks)


def _parse_background_blocks(
    value: str,
    request_payload: NewsSummaryRequest,
) -> list[BackgroundBlock] | None:
    lines = _background_lines(value)
    if not lines:
        return None

    parsed_blocks: list[BackgroundBlock] = []
    current_title: str | None = None
    current_stage: str | None = None
    current_body: list[str] = []

    for line in lines:
        header = _parse_background_header(line)
        if header:
            if current_stage is not None:
                parsed_blocks.append(
                    _build_background_block(
                        current_title or "",
                        current_stage,
                        current_body,
                        request_payload,
                    )
                )
            current_title, current_stage = header
            current_body = []
            continue

        stage = _normalize_stage_name(line)
        if stage is not None:
            if current_stage is not None:
                parsed_blocks.append(
                    _build_background_block(
                        current_title or "",
                        current_stage,
                        current_body,
                        request_payload,
                    )
                )
            current_title = ""
            current_stage = stage
            current_body = []
            continue

        current_body.append(line)

    if current_stage is not None:
        parsed_blocks.append(
            _build_background_block(
                current_title or "",
                current_stage,
                current_body,
                request_payload,
            )
        )

    return _select_stage_ordered_blocks(parsed_blocks)


def _background_lines(value: str) -> list[str]:
    normalized = (
        str(value or "")
        .replace("\r\n", "\n")
        .replace("\r", "\n")
        .replace("—", "-")
        .replace("–", "-")
        .replace("：", ":")
    )
    lines: list[str] = []
    for raw_line in normalized.split("\n"):
        line = re.sub(r"[ \t]+", " ", raw_line).strip()
        line = re.sub(r"^\s*(?:[-*#]+|\d+[.)])\s*", "", line)
        if line:
            lines.append(line)
    return lines


def _parse_background_header(line: str) -> tuple[str, str] | None:
    normalized = line.replace("—", "-").replace("–", "-").replace("：", ":")
    match = re.match(r"^(.+?)\s*[-:]\s*(.+?)$", normalized)
    if not match:
        return None

    left = match.group(1).strip()
    right = match.group(2).strip()
    right_stage = _normalize_stage_name(right)
    if right_stage:
        return left, right_stage

    left_stage = _normalize_stage_name(left)
    if left_stage:
        return right, left_stage
    return None


def _normalize_stage_name(value: str) -> str | None:
    normalized = re.sub(r"[\[\](){}]", "", str(value or "")).strip()
    normalized = re.sub(r"\s+", " ", normalized)
    return STAGE_ALIASES.get(normalized)


def _build_background_block(
    title: str,
    stage: str,
    body_lines: list[str],
    request_payload: NewsSummaryRequest,
) -> BackgroundBlock:
    content = _limit_sentences(" ".join(body_lines), 2)
    if not content:
        content = _issue_topic_sentence(request_payload, stage)

    normalized_title = re.sub(r"\s+", " ", title).strip(" -:：")
    if not normalized_title or _normalize_stage_name(normalized_title):
        normalized_title = _fallback_background_title(request_payload, stage)

    return BackgroundBlock(
        title=_limit_title_fragment(normalized_title),
        stage=stage,
        content=content,
    )


def _select_stage_ordered_blocks(
    blocks: list[BackgroundBlock],
) -> list[BackgroundBlock] | None:
    by_stage: dict[str, BackgroundBlock] = {}
    for block in blocks:
        if block.stage not in BACKGROUND_STAGE_NAMES:
            continue
        if block.stage in by_stage:
            previous = by_stage[block.stage]
            merged_content = _limit_sentences(
                f"{previous.content} {block.content}",
                2,
            )
            by_stage[block.stage] = BackgroundBlock(
                title=previous.title,
                stage=previous.stage,
                content=merged_content,
            )
            continue
        by_stage[block.stage] = block

    if not all(stage in by_stage for stage in BACKGROUND_STAGE_NAMES):
        return None
    return [by_stage[stage] for stage in BACKGROUND_STAGE_NAMES]


def _render_background_blocks(blocks: list[BackgroundBlock]) -> str:
    return "\n\n".join(
        f"{block.title} - {block.stage}\n{block.content}"
        for block in blocks
    )


def _remove_forbidden_sentences(value: str) -> str:
    sentences = _split_sentences(value)
    if not sentences:
        return "" if _contains_forbidden_system_phrase(value) else value.strip()
    kept = [
        sentence
        for sentence in sentences
        if not _contains_forbidden_system_phrase(sentence)
    ]
    return " ".join(kept).strip()


def _remove_forbidden_background_sentences(
    value: str,
    request_payload: NewsSummaryRequest,
) -> str:
    blocks = _parse_background_blocks(value, request_payload)
    if not blocks:
        return value

    cleaned_blocks: list[BackgroundBlock] = []
    for block in blocks:
        content = _remove_forbidden_sentences(block.content)
        if not content:
            content = _issue_topic_sentence(request_payload, block.stage)
        cleaned_blocks.append(
            BackgroundBlock(
                title=block.title
                if not _contains_forbidden_system_phrase(block.title)
                else _fallback_background_title(request_payload, block.stage),
                stage=block.stage,
                content=content,
            )
        )
    return _render_background_blocks(cleaned_blocks)


def _inspect_summary_quality(
    request_payload: NewsSummaryRequest,
    summary_ko: str,
    background_ko: str,
) -> list[str]:
    warnings: list[str] = []
    if not any(article.content for article in request_payload.articles):
        warnings.append("article_content_missing")
    if summary_ko and not _contains_hangul(summary_ko):
        warnings.append("summary_not_korean")
    if background_ko and not _contains_hangul(background_ko):
        warnings.append("background_not_korean")
    if summary_ko and not _has_valid_summary_sentence_count(summary_ko):
        warnings.append("summary_sentence_count_invalid")
    if background_ko and not _has_valid_background_format(background_ko):
        warnings.append("background_format_invalid")
    if summary_ko and len(summary_ko) < 35:
        warnings.append("summary_too_short")
    if background_ko and len(background_ko) < 150:
        warnings.append("background_too_short")
    if _contains_forbidden_system_phrase(summary_ko) or _contains_forbidden_system_phrase(
        background_ko
    ):
        warnings.append("forbidden_system_phrase")
    if _has_unsupported_numeric_claim(
        request_payload,
        f"{summary_ko}\n{background_ko}",
    ):
        warnings.append("unsupported_numeric_claim")
    if len(summary_ko) > MAX_SUMMARY_CHARS:
        warnings.append("summary_too_long")
    if len(background_ko) > MAX_BACKGROUND_CHARS:
        warnings.append("background_too_long")
    return warnings


def _has_valid_summary_sentence_count(value: str) -> bool:
    sentences = _split_sentences(value)
    if not sentences:
        return False
    return 2 <= len(sentences) <= 3


def _has_valid_background_format(value: str) -> bool:
    lines = [
        line.strip()
        for line in value.replace("\r\n", "\n").replace("\r", "\n").split("\n")
        if line.strip()
    ]
    if len(lines) != BACKGROUND_BLOCK_COUNT * 2:
        return False

    block_count = len(lines) // 2
    if block_count != BACKGROUND_BLOCK_COUNT:
        return False

    expected_stages = list(BACKGROUND_STAGE_NAMES)
    for index in range(0, len(lines), 2):
        header = lines[index]
        body = lines[index + 1]
        match = BACKGROUND_HEADER_PATTERN.match(header)
        if not match:
            return False

        title = match.group(1).strip()
        stage = match.group(2).strip()
        if not title or title in BACKGROUND_STAGE_NAMES:
            return False

        if stage != expected_stages[index // 2]:
            return False

        if not _contains_hangul(body):
            return False
        if re.search(r"https?://|^\s*[-*#]|\d+\.\s", body):
            return False
        if _contains_forbidden_system_phrase(header) or _contains_forbidden_system_phrase(body):
            return False
        if re.search(r"\((배경|전개|현재 상황)\)\s*$", body):
            return False

    return True


def _build_extractive_fallback_summary(
    request_payload: NewsSummaryRequest,
    used_article_ids: list[str],
    warnings: list[str],
) -> NewsSummaryResponse:
    evidence = _collect_fallback_evidence(request_payload)
    summary = _build_extractive_summary_text(request_payload, evidence)
    background = _build_extractive_background_text(
        request_payload,
        evidence,
    )

    deduped_warnings = list(dict.fromkeys(warnings))
    return NewsSummaryResponse(
        issue_id=request_payload.issue_id,
        issue_type=request_payload.issue_type,
        summary_ko=_limit_text(summary, MAX_SUMMARY_CHARS),
        background_ko=_limit_display_text(background, MAX_BACKGROUND_CHARS),
        keywords=evidence.keywords,
        model="extractive-fallback",
        fallback_type="EXTRACTIVE_FALLBACK",
        used_article_ids=used_article_ids,
        warnings=deduped_warnings,
    )


def _build_empty_fallback_summary(
    request_payload: NewsSummaryRequest,
    warnings: list[str],
) -> NewsSummaryResponse:
    topic = _issue_topic(request_payload)
    background = _render_background_blocks(
        [
            BackgroundBlock(
                title=_fallback_background_title(request_payload, "배경"),
                stage="배경",
                content=f"{topic} 사안은 아직 화면에 표시할 기사 근거가 정리되지 않았어요.",
            ),
            BackgroundBlock(
                title=_fallback_background_title(request_payload, "전개"),
                stage="전개",
                content="현재는 제목과 키워드를 기준으로 기본 상태만 표시하고 있어요.",
            ),
            BackgroundBlock(
                title=_fallback_background_title(request_payload, "현재 상황"),
                stage="현재 상황",
                content="근거 기사가 연결되면 자세한 요약을 다시 제공할 수 있어요.",
            ),
        ]
    )
    return NewsSummaryResponse(
        issue_id=request_payload.issue_id,
        issue_type=request_payload.issue_type,
        summary_ko=(
            f"{topic} 사안은 아직 요약에 사용할 기사 근거가 정리되지 않았어요."
        ),
        background_ko=_limit_display_text(background, MAX_BACKGROUND_CHARS),
        keywords=_fallback_response_keywords(request_payload),
        model="empty-fallback",
        fallback_type="EMPTY_FALLBACK",
        used_article_ids=[],
        warnings=list(dict.fromkeys(warnings)),
    )


def _collect_fallback_evidence(
    request_payload: NewsSummaryRequest,
) -> ExtractiveFallbackEvidence:
    content_sentence_candidates: list[tuple[int, int, int, str]] = []
    content_sentences: list[str] = []
    content_clauses: list[str] = []
    title_clauses: list[str] = []
    seen_content: set[str] = set()
    seen_content_clause: set[str] = set()
    seen_title: set[str] = set()
    issue_tokens = _article_similarity_tokens(
        NewsSummaryArticlePayload(
            id="issue",
            title=request_payload.title,
            content=" ".join(request_payload.keywords),
        )
    )

    candidate_articles = _select_relevance_candidate_articles(request_payload.articles)
    for article_index, article in enumerate(
        candidate_articles[
            : _max_summary_articles_for_prompt(request_payload.issue_type)
        ]
    ):
        title_clause = _clean_fallback_evidence_clause(article.title)
        if title_clause:
            _append_unique_clause(title_clauses, seen_title, title_clause, limit=3)

        if article.content:
            for sentence_index, sentence in enumerate(_split_sentences(article.content)):
                content_sentence = _clean_fallback_evidence_sentence(sentence)
                if not content_sentence:
                    continue
                content_sentence_candidates.append(
                    (
                        _snippet_overlap_score(content_sentence, issue_tokens),
                        article_index,
                        sentence_index,
                        content_sentence,
                    )
                )

    for _, _, _, sentence in sorted(
        content_sentence_candidates,
        key=lambda candidate: (-candidate[0], candidate[1], candidate[2]),
    ):
        _append_unique_clause(content_sentences, seen_content, sentence, limit=3)

    for sentence in content_sentences:
        content_clause = _clean_fallback_evidence_clause(sentence)
        if content_clause:
            _append_unique_clause(
                content_clauses,
                seen_content_clause,
                content_clause,
                limit=5,
            )

    return ExtractiveFallbackEvidence(
        content_sentences=content_sentences,
        content_clauses=content_clauses,
        title_clauses=title_clauses,
        keywords=_extract_fallback_keywords(request_payload, title_clauses),
    )


def _build_extractive_summary_text(
    request_payload: NewsSummaryRequest,
    evidence: ExtractiveFallbackEvidence,
) -> str:
    topic = _issue_topic(request_payload)
    keyword_phrase = _fallback_keyword_phrase(request_payload, evidence)

    if evidence.content_sentences:
        sentences = [
            _soften_fallback_summary_sentence(sentence)
            for sentence in evidence.content_sentences[:3]
        ]
        if len(sentences) == 1:
            sentences.append(
                f"{keyword_phrase} 흐름을 이해할 때 함께 참고할 핵심 내용으로 보입니다."
            )
    else:
        representative = _fallback_evidence_clause(evidence, 0, topic)
        sentences = [
            f"{representative} 내용이 주요 보도 흐름으로 확인돼요.",
            f"{keyword_phrase} 쟁점도 함께 언급되고 있어요.",
        ]

    return _remove_forbidden_sentences(" ".join(sentences)) or " ".join(
        sentences[:2]
    )


def _build_extractive_background_text(
    request_payload: NewsSummaryRequest,
    evidence: ExtractiveFallbackEvidence,
) -> str:
    topic = _issue_topic(request_payload)
    keyword_phrase = _fallback_keyword_phrase(request_payload, evidence)
    primary = _fallback_evidence_clause(evidence, 0, topic)
    secondary = _fallback_evidence_clause(evidence, 1, keyword_phrase)
    third = _fallback_evidence_clause(evidence, 2, secondary)

    blocks = [
        BackgroundBlock(
            title=_fallback_background_title(request_payload, "배경"),
            stage="배경",
            content=f"관련 보도는 {keyword_phrase} 흐름을 배경으로 다루고 있어요.",
        ),
        BackgroundBlock(
            title=_fallback_background_title(request_payload, "전개"),
            stage="전개",
            content=f"보도에서는 {primary} 내용을 중심으로 이 이슈가 전개되고 있어요.",
        ),
        BackgroundBlock(
            title=_fallback_background_title(request_payload, "현재 상황"),
            stage="현재 상황",
            content=f"현재는 {third} 부분을 중심으로 살펴볼 수 있어요.",
        ),
    ]
    return _render_background_blocks(blocks)


def _append_unique_clause(
    target: list[str],
    seen: set[str],
    value: str,
    limit: int,
) -> None:
    if len(target) >= limit:
        return
    key = _fallback_dedupe_key(value)
    if not key or key in seen:
        return
    seen.add(key)
    target.append(value)


def _clean_fallback_evidence_clause(value: str | None) -> str:
    normalized = _cleanup_generated_text(value or "")
    normalized = re.sub(r"https?://\S+", "", normalized).strip()
    normalized = re.sub(r"\s*관련\s*기사\s*\d+\s*$", "", normalized).strip()
    if not normalized or _contains_forbidden_system_phrase(normalized):
        return ""
    if not _contains_hangul(normalized):
        return ""
    return _sentence_to_clause(normalized)


def _clean_fallback_evidence_sentence(value: str | None) -> str:
    normalized = _cleanup_generated_text(value or "")
    normalized = re.sub(r"https?://\S+", "", normalized).strip()
    normalized = re.sub(r"^\s*[-*#]+\s*", "", normalized).strip()
    if not normalized or _contains_forbidden_system_phrase(normalized):
        return ""
    if not _contains_hangul(normalized):
        return ""
    if len(normalized) < 18:
        return ""
    return _ensure_sentence_punctuation(_limit_text(normalized, 150))


def _fallback_evidence_clause(
    evidence: ExtractiveFallbackEvidence,
    index: int,
    fallback: str,
) -> str:
    source = evidence.content_clauses or evidence.title_clauses
    if index < len(source):
        return source[index]
    return _sentence_to_clause(fallback)


def _extract_fallback_keywords(
    request_payload: NewsSummaryRequest,
    title_clauses: list[str],
) -> list[str]:
    blocked_tokens = _fallback_blocked_keyword_tokens(request_payload)
    counts: dict[str, int] = {}
    order: list[str] = []
    for title in title_clauses[:3]:
        for token in re.findall(r"[가-힣]{2,}", title):
            if token in blocked_tokens:
                continue
            if token not in counts:
                order.append(token)
                counts[token] = 0
            counts[token] += 1

    title_keywords = sorted(
        order,
        key=lambda token: (-counts[token], order.index(token)),
    )
    request_keywords = [
        _limit_title_fragment(keyword)
        for keyword in request_payload.keywords
        if keyword
        and _contains_hangul(keyword)
        and keyword not in blocked_tokens
    ]
    return list(dict.fromkeys([*title_keywords, *request_keywords]))[:3]


def _fallback_blocked_keyword_tokens(
    request_payload: NewsSummaryRequest,
) -> set[str]:
    country_tokens = _text_similarity_tokens(
        " ".join(
            [
                request_payload.country_code or "",
                request_payload.country_name or "",
            ]
        )
    )
    return {
        "관련",
        "기사",
        "보도",
        "이슈",
        "사안",
        "흐름",
        "현재",
        "주요",
        "내용",
        "상황",
        "대표",
        *country_tokens,
    }


def _fallback_keyword_phrase(
    request_payload: NewsSummaryRequest,
    evidence: ExtractiveFallbackEvidence,
) -> str:
    keywords = evidence.keywords
    if len(keywords) >= 2:
        return f"{keywords[0]}와 {keywords[1]}"
    if keywords:
        return keywords[0]
    return _keyword_clause(request_payload)


def _fallback_dedupe_key(value: str) -> str:
    return re.sub(r"[\s,.;:!?。！？'\"“”‘’()\[\]-]+", "", value).lower()


def _sentence_to_clause(value: str) -> str:
    normalized = re.sub(r"\s+", " ", str(value or "")).strip()
    normalized = normalized.strip("\"'“”‘’[]()")
    normalized = re.sub(r"[.!?。！？]+$", "", normalized).strip()
    if len(normalized) > 90:
        clipped = normalized[:90].rstrip()
        boundary = max(clipped.rfind(" "), clipped.rfind(","), clipped.rfind("·"))
        if boundary >= 35:
            clipped = clipped[:boundary]
        normalized = clipped.rstrip(" ,.;:") + "..."
    return normalized or "현재 상황"


def _soften_fallback_summary_sentence(value: str) -> str:
    clause = _sentence_to_clause(value)
    replacements = (
        (r"되었습니다$", "됐어요"),
        (r"됐습니다$", "됐어요"),
        (r"됐다고\s*합니다$", "됐다고 해요"),
        (r"되었다$", "됐어요"),
        (r"됐다$", "됐어요"),
        (r"했습니다$", "했어요"),
        (r"했다고\s*합니다$", "했다고 해요"),
        (r"했다$", "했어요"),
        (r"다뤄졌습니다$", "다뤄졌어요"),
        (r"다뤄졌다$", "다뤄졌어요"),
        (r"언급됐습니다$", "언급됐어요"),
        (r"언급됐다$", "언급됐어요"),
        (r"나타났습니다$", "나타났어요"),
        (r"나타났다$", "나타났어요"),
        (r"밝혔습니다$", "밝혔어요"),
        (r"밝혔다$", "밝혔어요"),
        (r"전했습니다$", "전했어요"),
        (r"전했다$", "전했어요"),
        (r"예상됩니다$", "예상된다는 내용도 담겼어요"),
        (r"예상된다$", "예상된다는 내용도 담겼어요"),
        (r"전망입니다$", "전망이라는 내용이 담겼어요"),
        (r"전망이다$", "전망이라는 내용이 담겼어요"),
        (r"있습니다$", "있어요"),
        (r"있다$", "있어요"),
        (r"입니다$", "이에요"),
        (r"이다$", "이에요"),
    )
    for pattern, replacement in replacements:
        updated = re.sub(pattern, replacement, clause)
        if updated != clause:
            return _ensure_sentence_punctuation(updated)
    return _ensure_sentence_punctuation(clause)


def _ensure_sentence_punctuation(value: str) -> str:
    normalized = re.sub(r"\s+", " ", str(value or "")).strip()
    if not normalized:
        return ""
    if re.search(r"[.!?。！？]$", normalized):
        return normalized
    return normalized + "."


def _issue_topic(request_payload: NewsSummaryRequest) -> str:
    title = _cleanup_generated_text(request_payload.title)
    title = re.sub(r"\s*이슈\s*$", "", title).strip()
    if title:
        return _limit_title_fragment(title)
    keywords = [keyword for keyword in request_payload.keywords[:3] if keyword]
    if keywords:
        return _limit_title_fragment(", ".join(keywords))
    return "현재 사안"


def _keyword_clause(request_payload: NewsSummaryRequest) -> str:
    keywords = [keyword for keyword in request_payload.keywords[:3] if keyword]
    if keywords:
        return ", ".join(keywords)
    return _issue_topic_sentence(request_payload, "현재 상황")


def _fallback_background_title(
    request_payload: NewsSummaryRequest,
    stage: str,
) -> str:
    topic = _issue_topic(request_payload)
    suffix_by_stage = {
        "배경": "이 주목받은 배경",
        "전개": "을 둘러싼 전개",
        "현재 상황": "의 현재 쟁점",
    }
    return _limit_title_fragment(f"{topic}{suffix_by_stage.get(stage, '의 흐름')}")


def _issue_topic_sentence(
    request_payload: NewsSummaryRequest,
    stage: str,
) -> str:
    topic = _issue_topic(request_payload)
    if stage == "배경":
        return f"{topic}이 이 사안을 이해하는 출발점으로 다뤄지고 있어요."
    if stage == "전개":
        return f"{topic}을 둘러싼 흐름이 주요 쟁점으로 언급되고 있어요."
    return f"현재는 {topic}과 관련된 상황을 차분히 살펴볼 필요가 있어요."


def _limit_title_fragment(value: str) -> str:
    normalized = re.sub(r"\s+", " ", str(value or "")).strip(" -:：")
    if len(normalized) <= 32:
        return normalized
    return normalized[:32].rstrip(" ,.;:") + "..."


def _split_sentences(value: str) -> list[str]:
    normalized = re.sub(r"\s+", " ", str(value or "")).strip()
    if not normalized:
        return []
    matches = list(re.finditer(r"[^.!?。！？]+[.!?。！？]", normalized))
    sentences = [match.group(0).strip() for match in matches if match.group(0).strip()]
    if matches:
        remainder = normalized[matches[-1].end() :].strip()
        if remainder:
            sentences.append(remainder)
    if sentences:
        return sentences
    return [normalized]


def _limit_sentences(value: str, max_sentences: int) -> str:
    normalized = _cleanup_generated_text(value)
    sentences = _split_sentences(normalized)
    if not sentences:
        return ""
    limited = " ".join(sentences[:max_sentences]).strip()
    if re.search(r"[.!?。！？]$", limited):
        return limited
    return limited + "."


def _contains_forbidden_system_phrase(value: str) -> bool:
    return any(
        pattern.search(str(value or ""))
        for pattern in FORBIDDEN_SYSTEM_PHRASE_PATTERNS
    )


def _has_unsupported_numeric_claim(
    request_payload: NewsSummaryRequest,
    generated_text: str,
) -> bool:
    generated_numbers = _extract_numeric_tokens(generated_text)
    if not generated_numbers:
        return False

    source_parts: list[str] = [
        request_payload.title,
        " ".join(request_payload.keywords),
    ]
    for article in request_payload.articles:
        source_parts.extend([article.title, article.content or ""])
    source_numbers = _extract_numeric_tokens("\n".join(source_parts))
    return any(number not in source_numbers for number in generated_numbers)


def _extract_numeric_tokens(value: str) -> set[str]:
    normalized = _normalize_numeric_text(value)
    tokens: set[str] = set()
    consumed_spans: list[tuple[int, int]] = []

    def add_match(
        pattern: str,
        handler: Callable[[re.Match[str]], set[str] | str],
        flags: int = re.IGNORECASE,
    ) -> None:
        for match in re.finditer(pattern, normalized, flags=flags):
            consumed_spans.append(match.span())
            produced = handler(match)
            if isinstance(produced, str):
                tokens.add(produced)
            else:
                tokens.update(produced)

    add_match(
        r"(?P<num>\d+(?:\.\d+)?)\s*(?P<scale>조|억|만|兆|億|万|billion|bn|b|million|mn|m)\s*(?P<unit>달러|dollars?|usd|\$)",
        _money_match_handler("usd"),
    )
    add_match(
        r"(?P<unit>\$|usd)\s*(?P<num>\d+(?:\.\d+)?)(?:\s*(?P<scale>billion|bn|b|million|mn|m))?",
        _money_match_handler("usd"),
    )
    add_match(
        r"(?P<num>\d+(?:\.\d+)?)(?:\s*(?P<scale>billion|bn|b|million|mn|m))?\s*(?P<unit>dollars?|usd)",
        _money_match_handler("usd"),
    )
    add_match(
        r"(?P<num>\d+(?:\.\d+)?)\s*(?P<scale>조|억|만|兆|億|万)?\s*(?P<unit>엔|円|yen|jpy)",
        _money_match_handler("jpy"),
    )
    add_match(
        r"(?P<num>\d+(?:\.\d+)?)\s*(?P<unit>%|퍼센트)",
        lambda match: f"percent:{_canonical_decimal(match.group('num'))}",
    )
    add_match(
        r"(?P<num>\d{2,4})\s*(?P<unit>년|年)",
        lambda match: f"year:{int(match.group('num'))}",
    )
    add_match(
        r"(?P<num>\d+(?:\.\d+)?)\s*(?P<scale>조|억|만|兆|億|万|billion|bn|million|mn)",
        lambda match: _scaled_number_tokens(match.group("num"), match.group("scale")),
    )

    generic_text = _blank_spans(normalized, consumed_spans)
    generic_tokens = re.findall(
        r"\d+(?:\.\d+)?\s*(?:명|건|원|위안|월|일|시간|개|차|위|배|km)?",
        generic_text,
        flags=re.IGNORECASE,
    )
    for token in generic_tokens:
        compact = re.sub(r"\s+", "", token).lower()
        if compact:
            tokens.add(f"number:{compact}")
    return tokens


def _normalize_numeric_text(value: str) -> str:
    normalized = unicodedata.normalize("NFKC", str(value or "")).lower()
    normalized = re.sub(r"(?<=\d),(?=\d)", "", normalized)
    normalized = normalized.replace("％", "%")
    return normalized


def _money_match_handler(currency: str):
    def handle(match: re.Match[str]) -> set[str]:
        amount = _scaled_decimal(match.group("num"), match.groupdict().get("scale"))
        if amount is None:
            return set()
        canonical_amount = _canonical_decimal(amount)
        return {
            f"money:{currency}:{canonical_amount}",
            f"scaled:{canonical_amount}",
        }

    return handle


def _scaled_number_tokens(
    number: str,
    scale: str | None,
) -> set[str]:
    amount = _scaled_decimal(number, scale)
    if amount is None:
        return set()
    return {f"scaled:{_canonical_decimal(amount)}"}


def _scaled_decimal(
    number: str,
    scale: str | None,
) -> Decimal | None:
    try:
        value = Decimal(str(number))
    except InvalidOperation:
        return None

    normalized_scale = (scale or "").lower()
    multiplier = {
        "만": Decimal("10000"),
        "万": Decimal("10000"),
        "억": Decimal("100000000"),
        "億": Decimal("100000000"),
        "조": Decimal("1000000000000"),
        "兆": Decimal("1000000000000"),
        "m": Decimal("1000000"),
        "mn": Decimal("1000000"),
        "million": Decimal("1000000"),
        "b": Decimal("1000000000"),
        "bn": Decimal("1000000000"),
        "billion": Decimal("1000000000"),
    }.get(normalized_scale, Decimal("1"))
    return value * multiplier


def _canonical_decimal(value: Decimal | str) -> str:
    decimal_value = value if isinstance(value, Decimal) else Decimal(str(value))
    if decimal_value == decimal_value.to_integral_value():
        return str(int(decimal_value))
    return format(decimal_value.normalize(), "f")


def _blank_spans(value: str, spans: list[tuple[int, int]]) -> str:
    if not spans:
        return value
    chars = list(value)
    for start, end in spans:
        for index in range(start, end):
            chars[index] = " "
    return "".join(chars)


def _contains_hangul(value: str) -> bool:
    return bool(re.search(r"[\uac00-\ud7a3]", value))


def _contains_japanese_or_cjk_script(value: str) -> bool:
    return bool(re.search(r"[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]", value))


def _is_korean_keyword_text(value: str) -> bool:
    return _contains_hangul(value) and not _contains_japanese_or_cjk_script(value)


def _limit_text(value: str, max_chars: int) -> str:
    normalized = re.sub(r"\s+", " ", str(value or "")).strip()
    if len(normalized) <= max_chars:
        return normalized

    clipped = normalized[:max_chars].rstrip()
    sentence_match = re.match(r"^(.{1,%d}?[.!?。]|.{1,%d}?다\.)" % (max_chars, max_chars), clipped)
    if sentence_match:
        return sentence_match.group(1).strip()
    return clipped.rstrip(" ,.;:") + "..."


def _limit_display_text(value: str, max_chars: int) -> str:
    normalized = str(value or "").replace("\r\n", "\n").replace("\r", "\n")
    lines: list[str] = []
    previous_blank = False
    for raw_line in normalized.split("\n"):
        line = re.sub(r"[ \t]+", " ", raw_line).strip()
        if not line:
            if lines and not previous_blank:
                lines.append("")
                previous_blank = True
            continue
        lines.append(line)
        previous_blank = False
    normalized = "\n".join(lines).strip()
    if len(normalized) <= max_chars:
        return normalized

    clipped = normalized[:max_chars].rstrip()
    last_line_break = clipped.rfind("\n")
    if last_line_break >= max_chars * 0.6:
        return clipped[:last_line_break].strip()
    return clipped.rstrip(" ,.;:\n") + "..."
