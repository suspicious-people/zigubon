from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass

import httpx

from app.core.config import settings

logger = logging.getLogger("ai_service.translation")

TITLE_TRANSLATION_BATCH_SIZE = 40
MAX_TRANSLATED_TITLE_CHARS = 180


@dataclass(frozen=True)
class TitleTranslationItem:
    index: int
    title: str
    language: str | None = None


def translate_text(text: str, language: str) -> str:
    if language == "ko":
        return f"[KO] {text}"
    if language == "en":
        return f"[EN] {text}"
    return f"[{language.upper()}] {text}"


def translate_titles_to_ko(items: list[TitleTranslationItem]) -> dict[int, str]:
    candidates = [
        item
        for item in items
        if _needs_korean_translation(item.title, item.language)
    ]
    if not candidates:
        return {}

    if settings.llm_provider.lower() == "stub" or not settings.gms_key.strip():
        logger.warning(
            "[translation] skipped title translation reason=llm_unavailable candidates=%d",
            len(candidates),
        )
        return {}

    translations: dict[int, str] = {}
    for offset in range(0, len(candidates), TITLE_TRANSLATION_BATCH_SIZE):
        batch = candidates[offset : offset + TITLE_TRANSLATION_BATCH_SIZE]
        try:
            translations.update(_request_title_translation_batch(batch))
        except Exception as exc:
            logger.warning(
                "[translation] title translation batch failed offset=%d size=%d error=%s — 절반 배치로 재시도",
                offset,
                len(batch),
                exc,
            )
            translations.update(_retry_in_halved_batches(batch, offset))

    return translations


def _retry_in_halved_batches(
    batch: list[TitleTranslationItem],
    original_offset: int,
) -> dict[int, str]:
    """실패한 배치를 절반씩 나눠 재시도. 재시도도 실패하면 해당 항목만 건너뜀."""
    half = max(1, len(batch) // 2)
    result: dict[int, str] = {}
    for sub_offset in range(0, len(batch), half):
        sub_batch = batch[sub_offset : sub_offset + half]
        try:
            result.update(_request_title_translation_batch(sub_batch))
        except Exception as exc:
            logger.warning(
                "[translation] title translation retry failed offset=%d sub_offset=%d size=%d error=%s",
                original_offset,
                sub_offset,
                len(sub_batch),
                exc,
            )
    return result


def _request_title_translation_batch(
    items: list[TitleTranslationItem],
) -> dict[int, str]:
    payload = {
        "model": settings.openai_news_summary_repair_model,
        "reasoning_effort": settings.openai_news_summary_repair_reasoning_effort,
        "max_completion_tokens": max(300, 100 * len(items)),
        "response_format": {
            "type": "json_schema",
            "json_schema": _title_translation_response_schema(),
        },
        "messages": [
            {
                "role": "system",
                "content": (
                    "당신은 뉴스 서비스용 기사 제목 번역기입니다. "
                    "입력 제목을 자연스러운 한국어 기사 제목으로 번역하세요. "
                    "제품명, 인명, 지명, 기업명은 한국어 독자가 알아볼 수 있게 음역하거나 널리 쓰는 한국어 표기를 사용하세요. "
                    "내용을 요약하거나 새로운 사실을 추가하지 말고, 원제의 핵심 의미를 유지하세요."
                ),
            },
            {
                "role": "user",
                "content": json.dumps(
                    {
                        "items": [
                            {
                                "index": item.index,
                                "language": item.language,
                                "title": item.title,
                            }
                            for item in items
                        ]
                    },
                    ensure_ascii=False,
                ),
            },
        ],
    }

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
                "Connection": "close",
            },
        )

    response.raise_for_status()
    response_payload = response.json()
    content = _extract_message_content(response_payload)
    return _parse_title_translation_content(content)


def _extract_message_content(response_payload: dict[str, object]) -> str:
    choices = response_payload.get("choices")
    if not isinstance(choices, list) or not choices:
        raise ValueError("translation response has no choices")

    first_choice = choices[0]
    if not isinstance(first_choice, dict):
        raise ValueError("translation response choice is invalid")

    message = first_choice.get("message")
    if not isinstance(message, dict):
        raise ValueError("translation response message is invalid")

    content = message.get("content")
    if not isinstance(content, str) or not content.strip():
        raise ValueError("translation response content is empty")

    return content


def _parse_title_translation_content(content: str) -> dict[int, str]:
    parsed = json.loads(_strip_code_fence(content))
    translations = parsed.get("translations") if isinstance(parsed, dict) else None
    if not isinstance(translations, list):
        raise ValueError("translation response missing translations")

    result: dict[int, str] = {}
    for item in translations:
        if not isinstance(item, dict):
            continue
        try:
            index = int(item.get("index"))
        except (TypeError, ValueError):
            continue

        title = _normalize_translated_title(item.get("title_ko"))
        if title:
            result[index] = title

    return result


def _title_translation_response_schema() -> dict[str, object]:
    return {
        "name": "article_title_translations",
        "strict": True,
        "schema": {
            "type": "object",
            "additionalProperties": False,
            "required": ["translations"],
            "properties": {
                "translations": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "additionalProperties": False,
                        "required": ["index", "title_ko"],
                        "properties": {
                            "index": {"type": "integer"},
                            "title_ko": {"type": "string"},
                        },
                    },
                }
            },
        },
    }


def _needs_korean_translation(title: str, language: str | None) -> bool:
    normalized = str(title or "").strip()
    if not normalized:
        return False
    if _contains_hangul(normalized):
        return False
    return _normalize_language(language) != "ko"


def _normalize_language(language: str | None) -> str:
    return str(language or "").strip().lower()


def _normalize_translated_title(value: object) -> str | None:
    normalized = re.sub(r"\s+", " ", str(value or "")).strip()
    if not normalized or not _contains_hangul(normalized):
        return None
    if len(normalized) <= MAX_TRANSLATED_TITLE_CHARS:
        return normalized
    return normalized[:MAX_TRANSLATED_TITLE_CHARS].rstrip(" ,.;:") + "..."


def _strip_code_fence(value: str) -> str:
    normalized = str(value or "").strip()
    match = re.search(
        r"```(?:json)?\s*(.*?)\s*```",
        normalized,
        flags=re.DOTALL | re.IGNORECASE,
    )
    if match:
        return match.group(1).strip()
    return normalized


def _contains_hangul(value: str) -> bool:
    return bool(re.search(r"[가-힣]", value or ""))
