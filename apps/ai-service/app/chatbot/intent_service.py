from __future__ import annotations

from datetime import date
import hashlib
import json
import logging
import re
import time
from typing import Literal
from uuid import uuid4

import httpx

from pydantic import BaseModel, Field, ValidationError, field_validator, model_validator
from redis.exceptions import RedisError

from app.core.config import settings
from app.db.redis import get_redis_client

logger = logging.getLogger("ai_service.chatbot")

IntentType = Literal[
    "GREETING",
    "THANKS",
    "CLOSE_CHATBOT_PANEL",
    "MINIMIZE_CHATBOT_PANEL",
    "ENABLE_VOICE_MODE",
    "DISABLE_VOICE_MODE",
    "ENABLE_SPEECH_ANSWER",
    "DISABLE_SPEECH_ANSWER",
    "REQUEST_MICROPHONE_PERMISSION",
    "REQUEST_NOTIFICATION_PERMISSION",
    "PERSONAL_ISSUE",
    "WORLD_TOP_ISSUE",
    "WEATHER",
    "ISSUE_QA",
    "WEATHER_QA",
    "GENERAL_QA",
    "COUNTRY_ISSUE_LIST",
    "COUNTRY_ISSUE_DETAIL",
    "SUB_ISSUE_LIST",
    "SUB_ISSUE_DETAIL",
    "RESET_GLOBE_VIEW",
    "CURRENT_TIME_VIEW",
    "UNKNOWN",
]


class ContextIssueItem(BaseModel):
    index: int
    issue_id: str
    title_ko: str
    country_id: str


class ContextSubIssueItem(BaseModel):
    index: int
    sub_issue_id: str
    title_ko: str
    parent_issue_id: str


class IntentParseContext(BaseModel):
    previous_intent: IntentType | None = None
    previous_weather_location_name: str | None = None
    active_country_id: str | None = None
    selected_country_id: str | None = None
    selected_issue_id: str | None = None
    selected_sub_issue_id: str | None = None
    current_date: str | None = None
    current_date_time: str | None = None
    active_modal_type: str | None = None
    active_panel_type: str | None = None
    visible_issue_list: list[ContextIssueItem] = Field(default_factory=list)
    visible_sub_issue_list: list[ContextSubIssueItem] = Field(default_factory=list)


class IntentActionParams(BaseModel):
    location_name: str | None = None
    date_text: str | None = None
    relevance_scope: str | None = None
    ranking_scope: str | None = None
    ranking_period: str | None = None
    country_id: str | None = None
    issue_id: str | None = None
    issue_number: int | None = None
    sub_issue_id: str | None = None
    sub_issue_number: int | None = None

    @field_validator("*", mode="before")
    @classmethod
    def normalize_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            return value
        normalized = value.strip()
        return normalized or None


class IntentAction(BaseModel):
    intent: IntentType
    raw_segment: str
    params: IntentActionParams = Field(default_factory=IntentActionParams)

    @field_validator("raw_segment", mode="before")
    @classmethod
    def normalize_raw_segment(cls, value: str) -> str:
        normalized = value.strip()
        return normalized


class IntentParseRequest(BaseModel):
    message: str
    context: IntentParseContext = Field(default_factory=IntentParseContext)

    @field_validator("message", mode="before")
    @classmethod
    def normalize_message(cls, value: str) -> str:
        return value.strip()


class IntentParseResult(BaseModel):
    actions: list[IntentAction]
    confidence: float
    fallback_recommended: bool = False
    source: Literal["llm"] = "llm"

    @field_validator("confidence", mode="before")
    @classmethod
    def clamp_confidence(cls, value: float) -> float:
        if value is None:
            return 0.0
        return max(0.0, min(1.0, float(value)))

    @model_validator(mode="after")
    def validate_actions(self) -> "IntentParseResult":
        if not self.actions:
            self.fallback_recommended = True
            return self

        if len(self.actions) > 2:
            self.actions = self.actions[:2]

        if all(action.intent == "UNKNOWN" for action in self.actions):
            self.fallback_recommended = True

        return self


class IntentParseServiceError(RuntimeError):
    """Raised when the LLM intent parse service cannot return a valid result."""


INTENT_PARSE_RESPONSE_SCHEMA = {
    "name": "intent_parse_result",
    "strict": True,
    "schema": {
        "type": "object",
        "additionalProperties": False,
        "required": ["actions", "confidence", "fallback_recommended", "source"],
        "properties": {
            "actions": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": ["intent", "raw_segment", "params"],
                    "properties": {
                        "intent": {
                            "type": "string",
                            "enum": [
                                "GREETING",
                                "THANKS",
                                "CLOSE_CHATBOT_PANEL",
                                "MINIMIZE_CHATBOT_PANEL",
                                "ENABLE_VOICE_MODE",
                                "DISABLE_VOICE_MODE",
                                "ENABLE_SPEECH_ANSWER",
                                "DISABLE_SPEECH_ANSWER",
                                "REQUEST_MICROPHONE_PERMISSION",
                                "REQUEST_NOTIFICATION_PERMISSION",
                                "PERSONAL_ISSUE",
                                "WORLD_TOP_ISSUE",
                                "WEATHER",
                                "ISSUE_QA",
                                "WEATHER_QA",
                                "GENERAL_QA",
                                "COUNTRY_ISSUE_LIST",
                                "COUNTRY_ISSUE_DETAIL",
                                "SUB_ISSUE_LIST",
                                "SUB_ISSUE_DETAIL",
                                "RESET_GLOBE_VIEW",
                                "CURRENT_TIME_VIEW",
                                "UNKNOWN",
                            ],
                        },
                        "raw_segment": {"type": "string"},
                        "params": {
                            "type": "object",
                            "additionalProperties": False,
                            "required": [
                                "location_name",
                                "date_text",
                                "relevance_scope",
                                "ranking_scope",
                                "ranking_period",
                                "country_id",
                                "issue_id",
                                "issue_number",
                                "sub_issue_id",
                                "sub_issue_number",
                            ],
                            "properties": {
                                "location_name": {
                                    "type": ["string", "null"],
                                },
                                "date_text": {
                                    "type": ["string", "null"],
                                },
                                "relevance_scope": {
                                    "type": ["string", "null"],
                                },
                                "ranking_scope": {
                                    "type": ["string", "null"],
                                },
                                "ranking_period": {
                                    "type": ["string", "null"],
                                },
                                "country_id": {
                                    "type": ["string", "null"],
                                },
                                "issue_id": {
                                    "type": ["string", "null"],
                                },
                                "issue_number": {
                                    "type": ["integer", "null"],
                                },
                                "sub_issue_id": {
                                    "type": ["string", "null"],
                                },
                                "sub_issue_number": {
                                    "type": ["integer", "null"],
                                },
                            },
                        },
                    },
                },
            },
            "confidence": {
                "type": "number",
            },
            "fallback_recommended": {
                "type": "boolean",
            },
            "source": {
                "type": "string",
                "enum": ["llm"],
            },
        },
    },
}


def parse_intent(
    request_payload: IntentParseRequest,
    trace_id: str | None = None,
) -> IntentParseResult:
    started_at = time.perf_counter()
    if settings.llm_provider.lower() == "stub":
        raise IntentParseServiceError("LLM provider is set to stub.")

    if not settings.gms_key.strip():
        raise IntentParseServiceError("GMS_KEY is not configured.")

    cached_result = _get_cached_intent_result(request_payload, trace_id=trace_id)
    if cached_result:
        logger.info(
            "[chatbot][ai][%s] parse_intent_cache_hit total_ms=%.1f actions=%s confidence=%.2f fallback=%s",
            trace_id or "-",
            (time.perf_counter() - started_at) * 1000,
            len(cached_result.actions),
            cached_result.confidence,
            cached_result.fallback_recommended,
        )
        return cached_result

    response_payload = _request_chat_completion(request_payload, trace_id=trace_id)
    content = _extract_message_content(response_payload)

    try:
        parse_started_at = time.perf_counter()
        parsed_json = json.loads(_cleanup_json_text(content))
        result = IntentParseResult.model_validate(parsed_json)
        _set_cached_intent_result(request_payload, result, trace_id=trace_id)
        logger.info(
            "[chatbot][ai][%s] parse_intent_done total_ms=%.1f parse_ms=%.1f actions=%s confidence=%.2f fallback=%s",
            trace_id or "-",
            (time.perf_counter() - started_at) * 1000,
            (time.perf_counter() - parse_started_at) * 1000,
            len(result.actions),
            result.confidence,
            result.fallback_recommended,
        )
        return result
    except (json.JSONDecodeError, ValidationError) as exc:
        raise IntentParseServiceError("Invalid LLM JSON response.") from exc


def _get_cached_intent_result(
    request_payload: IntentParseRequest,
    trace_id: str | None = None,
) -> IntentParseResult | None:
    if not settings.chat_intent_cache_enabled:
        return None

    cache_key = _build_intent_cache_key(request_payload)
    started_at = time.perf_counter()
    try:
        cached_payload = get_redis_client().get(cache_key)
    except RedisError as exc:
        logger.warning(
            "[chatbot][ai][%s] intent_cache_get_failed elapsed_ms=%.1f error=%s",
            trace_id or "-",
            (time.perf_counter() - started_at) * 1000,
            exc.__class__.__name__,
        )
        return None

    elapsed_ms = (time.perf_counter() - started_at) * 1000
    if not cached_payload:
        logger.info(
            "[chatbot][ai][%s] intent_cache_miss elapsed_ms=%.1f",
            trace_id or "-",
            elapsed_ms,
        )
        return None

    try:
        result = IntentParseResult.model_validate_json(cached_payload)
        logger.info(
            "[chatbot][ai][%s] intent_cache_get_done elapsed_ms=%.1f",
            trace_id or "-",
            elapsed_ms,
        )
        return result
    except ValidationError as exc:
        logger.warning(
            "[chatbot][ai][%s] intent_cache_invalid elapsed_ms=%.1f",
            trace_id or "-",
            elapsed_ms,
        )
        try:
            get_redis_client().delete(cache_key)
        except RedisError:
            pass
        return None


def _set_cached_intent_result(
    request_payload: IntentParseRequest,
    result: IntentParseResult,
    trace_id: str | None = None,
) -> None:
    if not settings.chat_intent_cache_enabled:
        return

    if (
        result.fallback_recommended
        or result.confidence < settings.chat_intent_cache_min_confidence
        or any(action.intent == "UNKNOWN" for action in result.actions)
    ):
        return

    cache_key = _build_intent_cache_key(request_payload)
    started_at = time.perf_counter()
    try:
        get_redis_client().setex(
            cache_key,
            settings.chat_intent_cache_ttl_seconds,
            result.model_dump_json(),
        )
        logger.info(
            "[chatbot][ai][%s] intent_cache_set_done elapsed_ms=%.1f ttl=%s",
            trace_id or "-",
            (time.perf_counter() - started_at) * 1000,
            settings.chat_intent_cache_ttl_seconds,
        )
    except RedisError as exc:
        logger.warning(
            "[chatbot][ai][%s] intent_cache_set_failed elapsed_ms=%.1f error=%s",
            trace_id or "-",
            (time.perf_counter() - started_at) * 1000,
            exc.__class__.__name__,
        )


def _build_intent_cache_key(request_payload: IntentParseRequest) -> str:
    context = request_payload.context
    payload = {
        "version": settings.chat_intent_cache_version,
        "model": settings.openai_intent_model,
        "reasoning_effort": settings.openai_intent_reasoning_effort,
        "today": date.today().isoformat(),
        "message": _normalize_cache_text(request_payload.message),
        "previous_intent": context.previous_intent,
        "previous_weather_location_name": _normalize_cache_text(
            context.previous_weather_location_name or ""
        ),
        "active_country_id": context.active_country_id,
        "selected_country_id": context.selected_country_id,
        "selected_issue_id": context.selected_issue_id,
        "selected_sub_issue_id": context.selected_sub_issue_id,
        "current_date": context.current_date,
        "current_date_time": context.current_date_time,
        "active_modal_type": context.active_modal_type,
        "active_panel_type": context.active_panel_type,
        "visible_issue_ids": [
            [issue.index, issue.issue_id, issue.country_id]
            for issue in context.visible_issue_list[:10]
        ],
        "visible_sub_issue_ids": [
            [sub_issue.index, sub_issue.sub_issue_id, sub_issue.parent_issue_id]
            for sub_issue in context.visible_sub_issue_list[:10]
        ],
    }
    serialized = json.dumps(payload, ensure_ascii=False, sort_keys=True)
    digest = hashlib.sha256(serialized.encode("utf-8")).hexdigest()
    return f"chat:intent:{settings.chat_intent_cache_version}:{digest}"


def _normalize_cache_text(value: str) -> str:
    return re.sub(r"\s+", " ", value.strip().lower())


def _request_chat_completion(
    request_payload: IntentParseRequest,
    trace_id: str | None = None,
) -> dict[str, object]:
    messages = _build_messages(request_payload)
    payload = {
        "model": settings.openai_intent_model,
        "reasoning_effort": settings.openai_intent_reasoning_effort,
        "max_completion_tokens": settings.openai_intent_max_completion_tokens,
        "response_format": {
            "type": "json_schema",
            "json_schema": INTENT_PARSE_RESPONSE_SCHEMA,
        },
        "messages": messages,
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
        elapsed_ms = (time.perf_counter() - started_at) * 1000
        response_payload = response.json()
        usage = response_payload.get("usage")
        completion_details = {}
        if isinstance(usage, dict):
            raw_completion_details = usage.get("completion_tokens_details")
            if isinstance(raw_completion_details, dict):
                completion_details = raw_completion_details

        logger.info(
            "[chatbot][ai][%s] llm_http_done status=%s elapsed_ms=%.1f model=%s reasoning_effort=%s total_tokens=%s reasoning_tokens=%s",
            trace_id or "-",
            response.status_code,
            elapsed_ms,
            settings.openai_intent_model,
            settings.openai_intent_reasoning_effort,
            usage.get("total_tokens") if isinstance(usage, dict) else "-",
            completion_details.get("reasoning_tokens", "-"),
        )
        return response_payload
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise IntentParseServiceError(
            f"LLM HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise IntentParseServiceError("LLM read timeout.") from exc
    except httpx.RequestError as exc:
        raise IntentParseServiceError(
            f"LLM connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise IntentParseServiceError("LLM returned malformed JSON payload.") from exc
    except Exception as exc:
        raise IntentParseServiceError(
            f"LLM request failed unexpectedly: {exc.__class__.__name__}"
        ) from exc


def _build_messages(request_payload: IntentParseRequest) -> list[dict[str, str]]:
    context = request_payload.context
    system_prompt = """
You are an intent parser for a Korean chatbot UI.

Your only job is to convert the user's latest message into JSON for UI routing.
Do not answer the user's question.
Do not generate weather facts, issue facts, summaries, or explanations.
Only decide intent, parameters, and confidence.

Return valid JSON that matches the provided JSON schema exactly.

Supported intents:
- GREETING
- THANKS
- CLOSE_CHATBOT_PANEL
- MINIMIZE_CHATBOT_PANEL
- ENABLE_VOICE_MODE
- DISABLE_VOICE_MODE
- ENABLE_SPEECH_ANSWER
- DISABLE_SPEECH_ANSWER
- REQUEST_MICROPHONE_PERMISSION
- REQUEST_NOTIFICATION_PERMISSION
- PERSONAL_ISSUE
- WORLD_TOP_ISSUE
- WEATHER
- ISSUE_QA
- WEATHER_QA
- GENERAL_QA
- COUNTRY_ISSUE_LIST
- COUNTRY_ISSUE_DETAIL
- SUB_ISSUE_LIST
- SUB_ISSUE_DETAIL
- RESET_GLOBE_VIEW
- CURRENT_TIME_VIEW
- UNKNOWN

Important rules:
- Return at most 2 actions.
- Use GREETING for simple greetings like 'ㅎㅇ', '안녕', '하이', 'hello'.
- Use THANKS for simple gratitude like '고마워', '감사합니다', 'thanks'.
- Use CLOSE_CHATBOT_PANEL when the user asks to close or hide the chatbot/helper/chat window itself.
- Use MINIMIZE_CHATBOT_PANEL when the user asks to minimize, fold, shrink, or iconize the chatbot/helper/chat window.
- Use ENABLE_VOICE_MODE or DISABLE_VOICE_MODE when the user asks to turn voice recognition/microphone voice mode on or off.
- Use ENABLE_SPEECH_ANSWER or DISABLE_SPEECH_ANSWER when the user asks to turn spoken/TTS answers on or off.
- Use REQUEST_MICROPHONE_PERMISSION when the user asks to check, request, or open microphone permission.
- Use REQUEST_NOTIFICATION_PERMISSION when the user asks to check, request, or enable notification permission.
- Use RESET_GLOBE_VIEW when the user asks to reset the globe/map view, return to the initial view, or show the whole globe.
- Use CURRENT_TIME_VIEW when the user asks to move the time/date timeline back to now/current time.
- Use WEATHER when the user is asking about temperature, rain, snow, or weather conditions.
- Use WEATHER_QA when the user asks why/reason/background/difference/comparison/explanation questions about weather, temperature, climate, rain, snow, wind, heat, cold, or a previously viewed weather result. Korean colloquial forms like "왤캐 추워", "왤케 더워", and "여기 왜 추워" are WEATHER_QA. Do not put those questions into WEATHER location search.
- Do not use WEATHER for political/current-affairs words such as "정세", "국제정세", "정치", "외교", "안보", or "경제 동향"; those are issue/current-affairs requests.
- If the latest message is a short follow-up and previous_intent is WEATHER, you may infer WEATHER even when the latest message omits the word 'weather'.
- Use ISSUE_QA when the user asks why/reason/background/impact/prospect/difference/comparison/explanation questions about the currently selected issue, selected sub-issue, or a named issue. Use selected_issue_id/selected_sub_issue_id and visible lists to fill ids when possible.
- Use GENERAL_QA for stable educational explanation questions that are not weather, issue, country issue, screen context, or action requests, such as "지구는 왜 동그란걸까?", "지구는 why 둥글까", or "위도와 경도 차이가 뭐야?". Mixed Korean/English trigger words like why/how/what are allowed. Do not use GENERAL_QA for live/current news, stock prices, investment advice, medical, legal, or personal safety questions; return UNKNOWN for those.
- For PERSONAL_ISSUE, use relevance_scope when the user asks about "나한테 영향", "나랑 관련", "내게 중요한" style intent.
- For WORLD_TOP_ISSUE, use ranking_scope and ranking_period when they are implied, such as current/global/today.
- Use COUNTRY_ISSUE_LIST when the user asks to show issues/news/topics/current affairs for a country, including "미국 정세", "일본 정치", "이 나라 현황", or "국제정세". Put country_id when known.
- Use COUNTRY_ISSUE_DETAIL when the user asks to open/show/explain one issue. Use visible_issue_list and selected_issue_id to resolve "2번", "두 번째", "이 이슈", "방금 본 이슈".
- Use SUB_ISSUE_LIST when the user asks for child/sub issues of the current or named issue. Use selected_issue_id if the user says "이 이슈".
- Use SUB_ISSUE_DETAIL when the user asks to open/show one child/sub issue. Use visible_sub_issue_list to resolve "첫 번째 서브이슈", "2번 하위 이슈".
- For issue references by number, fill issue_number/sub_issue_number with the 1-based visible list index. Also fill issue_id/sub_issue_id if present in context.
- Do not invent ids. If an id cannot be resolved from context, leave it null and set fallback_recommended to true when the action cannot safely run.
- If you are unsure, return UNKNOWN and set fallback_recommended to true.
""".strip()

    user_prompt = json.dumps(
        {
            "today": date.today().isoformat(),
            "latest_message": request_payload.message,
            "context": {
                "previous_intent": context.previous_intent,
                "previous_weather_location_name": context.previous_weather_location_name,
                "active_country_id": context.active_country_id,
                "selected_country_id": context.selected_country_id,
                "selected_issue_id": context.selected_issue_id,
                "selected_sub_issue_id": context.selected_sub_issue_id,
                "current_date": context.current_date,
                "current_date_time": context.current_date_time,
                "active_modal_type": context.active_modal_type,
                "active_panel_type": context.active_panel_type,
                "visible_issue_list": [
                    issue.model_dump() for issue in context.visible_issue_list[:10]
                ],
                "visible_sub_issue_list": [
                    sub_issue.model_dump()
                    for sub_issue in context.visible_sub_issue_list[:10]
                ],
            },
        },
        ensure_ascii=False,
    )

    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _extract_message_content(response_payload: dict[str, object]) -> str:
    choices = response_payload.get("choices")
    if not isinstance(choices, list) or not choices:
        raise IntentParseServiceError("LLM response does not contain choices.")

    first_choice = choices[0]
    if not isinstance(first_choice, dict):
        raise IntentParseServiceError("LLM response choice is invalid.")

    message = first_choice.get("message")
    if not isinstance(message, dict):
        raise IntentParseServiceError("LLM response message is invalid.")

    refusal = message.get("refusal")
    if isinstance(refusal, str) and refusal.strip():
        raise IntentParseServiceError(f"LLM refusal: {refusal.strip()}")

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

    raise IntentParseServiceError("LLM response content is empty.")
def _cleanup_json_text(content: str) -> str:
    normalized = content.strip()
    if normalized.startswith("```"):
        normalized = normalized.strip("`")
        if normalized.lower().startswith("json"):
            normalized = normalized[4:]
    return normalized.strip()
