from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass
from uuid import uuid4

import httpx

from app.core.config import settings

logger = logging.getLogger("ai_service.translation")

TITLE_TRANSLATION_BATCH_SIZE = 40
MAX_TRANSLATED_TITLE_CHARS = 180
JAPANESE_SCRIPT_PATTERN = re.compile(r"[\u3040-\u30ff\u31f0-\u31ff]")
JAPANESE_CJK_PATTERN = re.compile(r"[\u4e00-\u9fff]")
ARABIC_SCRIPT_PATTERN = re.compile(r"[\u0600-\u06ff]")
STANDALONE_HANJA_ABBREVIATION_PATTERN = re.compile(
    r"(?<![\u4e00-\u9fff])([美中日北])(?![\u4e00-\u9fff])"
)
HANJA_ABBREVIATION_REPLACEMENTS = {
    "美": "미국",
    "中": "중국",
    "日": "일본",
    "北": "북한",
}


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
        translations.update(_request_title_translation_batch_with_item_retry(batch, offset))

    return translations


def _request_title_translation_batch_with_item_retry(
    items: list[TitleTranslationItem],
    offset: int,
) -> dict[int, str]:
    try:
        return _request_title_translation_batch(items)
    except Exception as exc:
        logger.warning(
            "[translation] title translation batch failed offset=%d size=%d error=%s",
            offset,
            len(items),
            exc,
        )

    translations: dict[int, str] = {}
    for item in items:
        try:
            translations.update(_request_title_translation_batch([item]))
        except Exception as exc:
            logger.warning(
                "[translation] title translation item failed index=%d language=%s error=%s",
                item.index,
                item.language,
                exc,
            )

    return translations


def _request_title_translation_batch(
    items: list[TitleTranslationItem],
) -> dict[int, str]:
    errors: list[str] = []
    for response_format, include_reasoning_effort in (
        ("json_schema", True),
        ("json_schema", False),
        ("json_object", False),
        ("plain_json", False),
    ):
        payload = _build_title_translation_payload(
            items,
            response_format=response_format,
            include_reasoning_effort=include_reasoning_effort,
        )
        try:
            response_payload = _post_title_translation_payload(payload)
            content = _extract_message_content(response_payload)
            translations = _parse_title_translation_content(content, items)
            _validate_complete_translation_result(items, translations)
            return translations
        except Exception as exc:
            error = _summarize_exception(exc)
            errors.append(error)
            logger.warning(
                "[translation] title translation request failed variant=%s reasoning_effort=%s size=%d error=%s",
                response_format,
                include_reasoning_effort,
                len(items),
                error,
            )

    raise ValueError("title translation request failed: " + " | ".join(errors))


def _build_title_translation_payload(
    items: list[TitleTranslationItem],
    *,
    response_format: str,
    include_reasoning_effort: bool,
) -> dict[str, object]:
    payload: dict[str, object] = {
        "model": settings.openai_news_summary_repair_model,
        "max_completion_tokens": max(
            300,
            min(1800, 90 * len(items)),
        ),
        "messages": [
            {
                "role": "system",
                "content": (
                    "당신은 뉴스 서비스용 기사 제목 번역기입니다. "
                    "입력 제목을 자연스러운 한국어 기사 제목으로 번역하세요. "
                    "제품명, 인명, 지명, 기업명은 한국어 독자가 알아볼 수 있게 음역하거나 널리 쓰는 한국어 표기를 사용하세요. "
                    "일본어, 중국어, 아랍어 문자를 남기지 말고 한자 약어는 한국어로 풀어 쓰세요. "
                    "예: 美는 미국, 中은 중국, 日은 일본, 北은 북한으로 씁니다. "
                    "내용을 요약하거나 새로운 사실을 추가하지 말고, 원제의 핵심 의미를 유지하세요. "
                    "반드시 {\"translations\":[{\"index\":0,\"title_ko\":\"...\"}]} 형태의 JSON 객체만 반환하세요."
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

    if include_reasoning_effort:
        payload["reasoning_effort"] = (
            settings.openai_news_summary_repair_reasoning_effort
        )

    if response_format == "json_schema":
        payload["response_format"] = {
            "type": "json_schema",
            "json_schema": _title_translation_response_schema(),
        }
    elif response_format == "json_object":
        payload["response_format"] = {"type": "json_object"}

    return payload


def _post_title_translation_payload(payload: dict[str, object]) -> dict[str, object]:
    client_request_id = str(uuid4())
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
    return response.json()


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


def _parse_title_translation_content(
    content: str,
    source_items: list[TitleTranslationItem] | None = None,
) -> dict[int, str]:
    parsed = json.loads(_strip_code_fence(content))
    translations = parsed.get("translations") if isinstance(parsed, dict) else None
    if not isinstance(translations, list):
        raise ValueError("translation response missing translations")

    result: dict[int, str] = {}
    source_item_by_index = {
        item.index: item
        for item in source_items or []
    }
    for item in translations:
        if not isinstance(item, dict):
            continue
        try:
            index = int(item.get("index"))
        except (TypeError, ValueError):
            continue

        title = _normalize_translated_title(
            item.get("title_ko"),
            source_item_by_index.get(index),
        )
        if title:
            result[index] = title

    return result


def _validate_complete_translation_result(
    items: list[TitleTranslationItem],
    translations: dict[int, str],
) -> None:
    missing_indexes = [
        item.index
        for item in items
        if item.index not in translations
    ]
    if missing_indexes:
        raise ValueError(
            "translation response missing valid indexes="
            + ",".join(str(index) for index in missing_indexes)
        )


def _summarize_exception(exc: Exception) -> str:
    if isinstance(exc, httpx.HTTPStatusError):
        response = exc.response
        body = _limit_log_text(response.text if response is not None else "")
        status_code = response.status_code if response is not None else "-"
        return f"http_status={status_code} body={body}"

    return _limit_log_text(f"{exc.__class__.__name__}: {exc}")


def _limit_log_text(value: str, limit: int = 240) -> str:
    normalized = re.sub(r"\s+", " ", str(value or "")).strip()
    if not normalized:
        return "-"
    if len(normalized) <= limit:
        return normalized
    return normalized[:limit].rstrip() + "..."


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


def _normalize_translated_title(
    value: object,
    source_item: TitleTranslationItem | None = None,
) -> str | None:
    normalized = re.sub(r"\s+", " ", str(value or "")).strip()
    normalized = _expand_standalone_hanja_abbreviations(normalized)
    if not normalized or not _contains_hangul(normalized):
        return None
    if _contains_disallowed_source_script(normalized, source_item):
        return None
    if len(normalized) <= MAX_TRANSLATED_TITLE_CHARS:
        return normalized
    return normalized[:MAX_TRANSLATED_TITLE_CHARS].rstrip(" ,.;:") + "..."


def _contains_disallowed_source_script(
    value: str,
    _source_item: TitleTranslationItem | None,
) -> bool:
    if ARABIC_SCRIPT_PATTERN.search(value):
        return True
    if JAPANESE_SCRIPT_PATTERN.search(value):
        return True
    if _contains_dense_cjk_leftover(value):
        return True
    return False


def _expand_standalone_hanja_abbreviations(value: str) -> str:
    return STANDALONE_HANJA_ABBREVIATION_PATTERN.sub(
        lambda match: HANJA_ABBREVIATION_REPLACEMENTS[match.group(1)],
        value,
    )


def _contains_dense_cjk_leftover(value: str) -> bool:
    cjk_runs = JAPANESE_CJK_PATTERN.findall(value)
    if len(cjk_runs) < 4:
        return False

    compact_length = len(re.sub(r"\s+", "", value))
    if compact_length == 0:
        return False

    return len(cjk_runs) / compact_length >= 0.25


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
