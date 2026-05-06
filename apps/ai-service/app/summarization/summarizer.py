from __future__ import annotations

import json
import logging
import re
import time
from typing import Literal
from uuid import uuid4

import httpx
from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.config import settings
from app.summarization.translator import translate_text

logger = logging.getLogger("ai_service.summarization")

IssueType = Literal["ROOT", "SUB"]

NEWS_SUMMARY_PROMPT_VERSION = "news-summary-v4"
MAX_ARTICLES_FOR_PROMPT = 8
MAX_ARTICLE_CONTENT_CHARS = 2200
MAX_TITLE_CHARS = 260
MAX_SUMMARY_CHARS = 420
MAX_BACKGROUND_CHARS = 1300


class NewsSummaryArticlePayload(BaseModel):
    id: str
    title: str
    content: str | None = None
    url: str | None = None
    source_name: str | None = None
    published_at: str | None = None
    language: str | None = None
    category: str | None = None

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
        if not self.articles:
            raise ValueError("at least one article is required.")
        return self


class NewsSummaryResponse(BaseModel):
    issue_id: str
    issue_type: IssueType
    summary_ko: str
    background_ko: str
    prompt_version: str = NEWS_SUMMARY_PROMPT_VERSION
    model: str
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
    prompt_articles = _select_prompt_articles(request_payload.articles)
    used_article_ids = [article.id for article in prompt_articles]

    if settings.llm_provider.lower() == "stub":
        result = _build_fallback_summary(
            request_payload,
            used_article_ids,
            warnings=["stub_provider"],
        )
        logger.info(
            "[summary][%s] fallback_summary_done issue_id=%s issue_type=%s total_ms=%.1f reason=stub_provider",
            trace_id or "-",
            request_payload.issue_id,
            request_payload.issue_type,
            (time.perf_counter() - started_at) * 1000,
        )
        return result

    if not settings.gms_key.strip():
        raise NewsSummaryServiceError("GMS_KEY is not configured.")

    response_payload = _request_chat_completion(
        request_payload,
        prompt_articles,
        trace_id=trace_id,
    )
    content = _extract_message_content(response_payload)

    try:
        parsed = json.loads(_cleanup_json_text(content))
        summary_text = _cleanup_generated_text(parsed.get("summary_ko", ""))
        background_text = _cleanup_generated_text(
            parsed.get("background_ko", ""),
            preserve_line_breaks=True,
        )
    except (json.JSONDecodeError, AttributeError) as exc:
        raise NewsSummaryServiceError("Invalid LLM JSON response.") from exc

    warnings = _inspect_summary_quality(
        request_payload,
        summary_text,
        background_text,
    )
    if not summary_text or not background_text:
        return _build_fallback_summary(
            request_payload,
            used_article_ids,
            warnings=[*warnings, "empty_llm_result"],
        )

    result = NewsSummaryResponse(
        issue_id=request_payload.issue_id,
        issue_type=request_payload.issue_type,
        summary_ko=_limit_text(summary_text, MAX_SUMMARY_CHARS),
        background_ko=_limit_display_text(background_text, MAX_BACKGROUND_CHARS),
        model=settings.openai_news_summary_model,
        used_article_ids=used_article_ids,
        warnings=warnings,
    )
    logger.info(
        "[summary][%s] summarize_done issue_id=%s issue_type=%s total_ms=%.1f summary_length=%s background_length=%s warnings=%s",
        trace_id or "-",
        request_payload.issue_id,
        request_payload.issue_type,
        (time.perf_counter() - started_at) * 1000,
        len(result.summary_ko),
        len(result.background_ko),
        ",".join(warnings) or "-",
    )
    return result


def _request_chat_completion(
    request_payload: NewsSummaryRequest,
    prompt_articles: list[NewsSummaryArticlePayload],
    trace_id: str | None = None,
) -> dict[str, object]:
    payload = {
        "model": settings.openai_news_summary_model,
        "reasoning_effort": settings.openai_news_summary_reasoning_effort,
        "max_completion_tokens": settings.openai_news_summary_max_completion_tokens,
        "response_format": {
            "type": "json_schema",
            "json_schema": _news_summary_response_schema(),
        },
        "messages": _build_messages(request_payload, prompt_articles),
    }
    client_request_id = trace_id or str(uuid4())
    started_at = time.perf_counter()
    try:
        with httpx.Client(
            timeout=settings.openai_timeout_seconds,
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
            "[summary][%s] llm_http_done status=%s elapsed_ms=%.1f model=%s reasoning_effort=%s total_tokens=%s reasoning_tokens=%s",
            trace_id or "-",
            response.status_code,
            (time.perf_counter() - started_at) * 1000,
            settings.openai_news_summary_model,
            settings.openai_news_summary_reasoning_effort,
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


def _build_system_prompt(issue_type: IssueType) -> str:
    issue_focus = (
        "메인 이슈(ROOT)는 여러 기사와 하위 흐름을 관통하는 핵심 변화, 원인, 파급효과를 묶어 설명하세요."
        if issue_type == "ROOT"
        else "서브 이슈(SUB)는 상위 이슈 안의 구체 쟁점 하나에 집중하고, 큰 흐름을 반복하지 마세요."
    )

    return f"""
당신은 한국어 뉴스 서비스의 이슈 요약 편집자이자 쉬운 설명을 쓰는 작성자입니다.
입력으로 제공된 기사 제목, 본문, 번역문, 키워드, 이슈 메타데이터만 근거로 사용하세요.
입력에 없는 사실, 수치, 원인, 전망, 인물 평가는 만들지 마세요.
서로 충돌하는 정보가 있으면 단정하지 말고 '보도에 따르면', '가능성이 제기된다'처럼 보수적으로 쓰세요.
{issue_focus}

출력은 JSON만 반환하세요.
summary_ko는 2문장 이내로, 사용자가 이 이슈의 현재 상황을 바로 이해하게 쓰세요.
background_ko는 단계별 배경지식입니다. 기사 내용을 길게 다시 요약하지 말고 이 상황이 왜 생겼는지와 어떤 흐름으로 현재 상황이 됐는지를 설명하세요.
background_ko는 '기본 배경', '발단', '갈등/문제 발생', '상황 확대', '최근 전개' 중 기사 근거가 있는 단계만 골라 시간 순서대로 나열하세요.
각 단계는 한 줄로 쓰고, 형식은 '기본 배경: 설명'처럼 소제목과 콜론을 사용하세요.
각 단계 설명은 1~2문장으로 짧게 쓰세요. 모든 단계가 항상 필요하지 않으므로 근거가 약한 단계는 만들지 마세요.
예를 들어 금 가격 이슈라면 기사에 근거가 있을 때 지정학적 불안, 물가 상승, 금리와 달러의 가격 변화, 중앙은행의 매입 같은 요인이 금 가격이나 금 보유 확대와 어떻게 이어졌는지 단계별로 설명하세요.
짧게 압축한 은유나 비유 표현을 쓰지 마세요. 예를 들어 '함정', '폭탄', '공포', '충격파' 같은 말은 제목에 있더라도 '투자 위험', '불확실성', '가격 하락 가능성', '시장 영향'처럼 구체적인 의미로 풀어 쓰세요.
문장은 일반 사용자가 쉽게 읽을 수 있는 자연스러운 한국어 설명문으로 쓰세요.
전문 용어는 필요할 때만 쓰고, 달러 변동은 '달러의 가격 변화', 매매 시점은 '거래 시점을 판단하는 일'처럼 가능한 한 쉽게 풀어 쓰세요.
근거가 기사 보도라는 점은 필요하면 '보도됐어요', '분석됐어요', '제기됐어요'처럼 자연스럽게 표현하세요.
마크다운, 목록, 출처 URL, 라벨, 이모지는 쓰지 마세요.
""".strip()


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


def _news_summary_response_schema() -> dict[str, object]:
    return {
        "name": "news_summary_result",
        "strict": True,
        "schema": {
            "type": "object",
            "additionalProperties": False,
            "required": ["summary_ko", "background_ko"],
            "properties": {
                "summary_ko": {
                    "type": "string",
                    "description": "이슈 현재 상황 요약. 한국어 2문장 이내.",
                },
                "background_ko": {
                    "type": "string",
                    "description": "기본 배경, 발단, 갈등/문제 발생, 상황 확대, 최근 전개 중 근거 있는 단계만 시간 순서로 나열한 배경지식.",
                },
            },
        },
    }


def _select_prompt_articles(
    articles: list[NewsSummaryArticlePayload],
) -> list[NewsSummaryArticlePayload]:
    with_content = [
        article
        for article in articles
        if (article.content and article.content.strip()) or article.title
    ]
    return with_content[:MAX_ARTICLES_FOR_PROMPT]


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
    if len(summary_ko) > MAX_SUMMARY_CHARS:
        warnings.append("summary_too_long")
    if len(background_ko) > MAX_BACKGROUND_CHARS:
        warnings.append("background_too_long")
    return warnings


def _build_fallback_summary(
    request_payload: NewsSummaryRequest,
    used_article_ids: list[str],
    warnings: list[str],
) -> NewsSummaryResponse:
    keywords = ", ".join(request_payload.keywords[:4])
    keyword_phrase = f" 주요 키워드는 {keywords}이다." if keywords else ""
    article_total = request_payload.article_count or len(request_payload.articles)
    source_names = [
        article.source_name
        for article in request_payload.articles
        if article.source_name
    ]
    source_phrase = ""
    if source_names:
        source_phrase = " 근거 기사는 " + ", ".join(dict.fromkeys(source_names[:3])) + " 등의 보도다."

    if request_payload.issue_type == "ROOT":
        summary = (
            f"{request_payload.title} 이슈가 관련 기사 {article_total}건을 중심으로 주요 흐름으로 묶였다."
            f"{keyword_phrase}"
        )
        background = (
            "제공된 기사와 이슈 메타데이터만으로 보수적으로 생성한 임시 요약이다."
            f"{source_phrase}"
        )
    else:
        summary = (
            f"{request_payload.title} 세부 이슈가 관련 기사 {article_total}건에서 확인됐다."
            f"{keyword_phrase}"
        )
        background = (
            "상위 이슈 안의 구체 쟁점을 설명하기 위한 임시 요약이며, 추가 본문 확보 시 갱신이 필요하다."
            f"{source_phrase}"
        )

    deduped_warnings = list(dict.fromkeys(warnings))
    return NewsSummaryResponse(
        issue_id=request_payload.issue_id,
        issue_type=request_payload.issue_type,
        summary_ko=_limit_text(summary, MAX_SUMMARY_CHARS),
        background_ko=_limit_display_text(background, MAX_BACKGROUND_CHARS),
        model="stub" if settings.llm_provider.lower() == "stub" else settings.openai_news_summary_model,
        used_article_ids=used_article_ids,
        warnings=deduped_warnings,
    )


def _contains_hangul(value: str) -> bool:
    return bool(re.search(r"[가-힣]", value))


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
    lines = [
        re.sub(r"[ \t]+", " ", line).strip()
        for line in normalized.split("\n")
    ]
    normalized = "\n".join(line for line in lines if line)
    if len(normalized) <= max_chars:
        return normalized

    clipped = normalized[:max_chars].rstrip()
    last_line_break = clipped.rfind("\n")
    if last_line_break >= max_chars * 0.6:
        return clipped[:last_line_break].strip()
    return clipped.rstrip(" ,.;:\n") + "..."
