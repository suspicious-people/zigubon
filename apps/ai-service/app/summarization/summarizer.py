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

NEWS_SUMMARY_PROMPT_VERSION = "news-summary-v6"
MAX_ARTICLES_FOR_PROMPT = 8
MAX_ARTICLE_CONTENT_CHARS = 2200
MAX_TITLE_CHARS = 260
MAX_SUMMARY_CHARS = 420
MAX_BACKGROUND_CHARS = 1300
BACKGROUND_STAGE_NAMES = (
    "기본 배경",
    "발단",
    "갈등/문제 발생",
    "상황 확대",
    "최근 전개",
)
BACKGROUND_HEADER_PATTERN = re.compile(
    r"^(.+?)\s+-\s+(" + "|".join(re.escape(stage) for stage in BACKGROUND_STAGE_NAMES) + r")$"
)
BACKGROUND_CRITICAL_WARNINGS = {
    "summary_not_korean",
    "background_not_korean",
    "background_format_invalid",
}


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
    critical_warnings = [
        warning for warning in warnings if warning in BACKGROUND_CRITICAL_WARNINGS
    ]
    if not summary_text or not background_text or critical_warnings:
        rejection_warning = (
            "empty_llm_result"
            if not summary_text or not background_text
            else "llm_output_rejected"
        )
        return _build_fallback_summary(
            request_payload,
            used_article_ids,
            warnings=[*warnings, rejection_warning],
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
기사끼리 강조점이 다르거나 아직 확인되지 않은 내용은 딱딱하게 단정하지 마세요. "아직은 어느 쪽이 맞다고 말하기 어려워요", "기사마다 강조하는 지점이 조금 달라요", "현재 기사만 보면 여기까지 확인돼요"처럼 부드럽고 쉬운 말로 설명하세요.
{issue_focus}

출력은 JSON만 반환하세요.
summary_ko는 2~3문장으로, 사용자가 이 이슈의 현재 상황과 왜 중요한지 바로 이해하게 쓰세요.
summary_ko도 딱딱한 기사체로 쓰지 마세요. 모든 문장이 "~다", "~습니다"로 끝나는 문어체가 되지 않게 하고, "커졌어요", "이어지고 있어요", "지켜볼 부분이에요"처럼 친절한 설명 말투를 섞어 쓰세요.
summary_ko는 너무 가볍게 말하지 말고, 뉴스 서비스에 어울리는 차분한 말투를 유지하세요.
background_ko는 기사 내용을 다시 늘어놓는 요약이 아니라, 처음 보는 사람이 "왜 이런 일이 생겼고 지금 어디까지 왔는지" 이해하도록 돕는 배경지식입니다.
background_ko는 2~5개의 배경 블록으로 쓰세요. 근거가 부족하면 2~3개만 써도 됩니다. 억지로 모든 단계를 채우지 마세요.
각 배경 블록은 반드시 두 줄로 쓰고, 블록 사이는 빈 줄 하나로 구분하세요.
첫 줄은 "내용이 드러나는 짧은 소제목 - 단계명" 형식으로 쓰세요. 예: "모두가 반도체를 원해요 - 발단"
첫 줄에서 "기본 배경", "발단", "갈등/문제 발생", "상황 확대", "최근 전개" 같은 단계명만 단독 소제목으로 쓰지 마세요. 단계명 앞에는 반드시 구체적인 내용형 소제목이 있어야 합니다.
둘째 줄은 쉬운 설명 1~2문장입니다. 본문 끝에 "(발단)"처럼 단계명을 괄호로 다시 붙이지 마세요.
사용할 수 있는 단계명은 "기본 배경", "발단", "갈등/문제 발생", "상황 확대", "최근 전개"입니다. 기사 근거가 있는 단계만 시간 순서대로 고르세요.
예를 들어 금 가격 이슈라면 기사에 근거가 있을 때 지정학적 불안, 물가 상승, 금리와 달러의 가격 변화, 중앙은행의 매입 같은 요인이 금 가격이나 금 보유 확대와 어떻게 이어졌는지 쉬운 흐름으로 설명하세요.
짧게 압축한 은유나 비유 표현을 쓰지 마세요. 예를 들어 '함정', '폭탄', '공포', '충격파' 같은 말은 제목에 있더라도 '투자 위험', '불확실성', '가격 하락 가능성', '시장 영향'처럼 구체적인 의미로 풀어 쓰세요.
문장은 일반 사용자가 쉽게 읽을 수 있는 자연스러운 한국어 설명문으로 쓰세요.
전문 용어는 필요할 때만 쓰고, 달러 변동은 '달러의 가격 변화', 매매 시점은 '거래 시점을 판단하는 일'처럼 가능한 한 쉽게 풀어 쓰세요.
근거가 기사 보도라는 점은 필요할 때만 자연스럽게 녹이세요. 같은 표현을 반복하지 마세요.
마크다운, 번호 목록, 출처 URL, 이모지는 쓰지 마세요.

좋은 background_ko 예시 1:
오래 쌓인 이민과 정착 문제 - 기본 배경
전쟁과 경제난을 피해 유럽으로 온 사람들이 늘면서, 여러 나라에서는 이민자 정착과 사회 통합 문제가 계속 쌓여 왔어요.

한 사건이 논쟁의 불씨가 됐어요 - 발단
최근 특정 사건이 알려지면서 이민 정책을 더 엄격히 봐야 한다는 목소리와 차별을 경계해야 한다는 목소리가 함께 커졌어요.

서로 다른 해석이 부딪히는 상황 - 갈등/문제 발생
현재 기사만 보면 한쪽으로 단정하기는 어려워요. 다만 같은 사건을 두고 안전 문제로 보는 시각과 공동체 갈등으로 보는 시각이 함께 나타나고 있어요.

좋은 background_ko 예시 2:
모두가 반도체를 원해요 - 발단
AI 서버와 고성능 메모리 수요가 늘면서 한국 수출에서 반도체가 다시 중요한 역할을 하고 있어요.

수출 지표가 기대를 키웠어요 - 최근 전개
최근 수출액이 크게 늘었다는 기사들이 나오면서 기업 실적과 경기 회복에 대한 기대도 같이 커졌어요.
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
                    "description": "이슈 현재 상황과 중요성을 쉬운 한국어 설명 말투로 정리한 요약. 2~3문장.",
                },
                "background_ko": {
                    "type": "string",
                    "description": "'내용형 소제목 - 단계명'과 쉬운 설명을 두 줄 블록으로 구성한 배경지식. 근거 있는 단계만 시간 순서로 작성.",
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
    if summary_ko and not _has_valid_summary_sentence_count(summary_ko):
        warnings.append("summary_sentence_count_invalid")
    if background_ko and not _has_valid_background_format(background_ko):
        warnings.append("background_format_invalid")
    if len(summary_ko) > MAX_SUMMARY_CHARS:
        warnings.append("summary_too_long")
    if len(background_ko) > MAX_BACKGROUND_CHARS:
        warnings.append("background_too_long")
    return warnings


def _has_valid_summary_sentence_count(value: str) -> bool:
    sentences = re.findall(r"[^.!?。！？]+[.!?。！？]", value.strip())
    if not sentences:
        return False
    return 2 <= len(sentences) <= 3


def _has_valid_background_format(value: str) -> bool:
    lines = [
        line.strip()
        for line in value.replace("\r\n", "\n").replace("\r", "\n").split("\n")
        if line.strip()
    ]
    if len(lines) < 4 or len(lines) > 10 or len(lines) % 2 != 0:
        return False

    block_count = len(lines) // 2
    if block_count < 2 or block_count > 5:
        return False

    previous_stage_index = -1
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

        stage_index = BACKGROUND_STAGE_NAMES.index(stage)
        if stage_index < previous_stage_index:
            return False
        previous_stage_index = stage_index

        if not _contains_hangul(body):
            return False
        if re.search(r"https?://|^\s*[-*#]|\d+\.\s", body):
            return False
        if re.search(r"\((기본 배경|발단|갈등/문제 발생|상황 확대|최근 전개)\)\s*$", body):
            return False

    return True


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
    source_sentence = ""
    if source_names:
        source_sentence = (
            "근거 기사는 "
            + ", ".join(dict.fromkeys(source_names[:3]))
            + " 등의 보도예요."
        )

    if request_payload.issue_type == "ROOT":
        summary = (
            f"{request_payload.title} 이슈가 관련 기사 {article_total}건을 중심으로 주요 흐름으로 묶였다."
            f"{keyword_phrase}"
        )
        background = (
            "근거가 아직 적어요 - 기본 배경\n"
            f"현재 연결된 기사 {article_total}건과 이슈 정보만으로 먼저 정리한 설명이에요. "
            "더 많은 기사 본문이 모이면 왜 이런 흐름이 생겼는지 다시 자세히 다듬을 수 있어요."
        )
    else:
        summary = (
            f"{request_payload.title} 세부 이슈가 관련 기사 {article_total}건에서 확인됐다."
            f"{keyword_phrase}"
        )
        background = (
            "상위 이슈 안에서 확인된 세부 흐름 - 기본 배경\n"
            f"현재 연결된 기사 {article_total}건으로 이 세부 이슈를 먼저 정리했어요. "
            "추가 본문이 확보되면 어떤 사건에서 시작됐는지 더 자연스럽게 보완할 수 있어요."
        )

    if source_sentence:
        background += (
            "\n\n지금 확인한 근거 기사 - 최근 전개\n"
            f"{source_sentence} 이 내용을 바탕으로 우선 흐름만 잡아둔 상태예요."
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
