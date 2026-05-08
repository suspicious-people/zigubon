from __future__ import annotations

import json
import logging
import re
import time
from uuid import uuid4

import httpx
from pydantic import BaseModel, Field, field_validator

from app.chatbot.weather_speech_service import WeatherTodayPayload
from app.core.config import settings

logger = logging.getLogger("ai_service.chatbot.weather_qa")

MAX_WEATHER_RESPONSE_CHARS = 100


class WeatherQaRequest(BaseModel):
    question: str
    weather: WeatherTodayPayload | None = None
    comparisonWeather: WeatherTodayPayload | None = None

    @field_validator("question", mode="before")
    @classmethod
    def normalize_question(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("question is required")
        return normalized


class WeatherQaResponse(BaseModel):
    answerText: str
    speechText: str
    source: str = Field(default="llm-weather-qa-v1")


class WeatherQaServiceError(RuntimeError):
    """Raised when the weather QA service cannot return text."""


def answer_weather_question(
    request_payload: WeatherQaRequest,
    trace_id: str | None = None,
) -> WeatherQaResponse:
    started_at = time.perf_counter()
    if settings.llm_provider.lower() == "stub":
        raise WeatherQaServiceError("LLM provider is set to stub.")

    if not settings.gms_key.strip():
        raise WeatherQaServiceError("GMS_KEY is not configured.")

    response_payload = _request_chat_completion(request_payload, trace_id=trace_id)
    answer_text = _cleanup_answer_text(_extract_message_content(response_payload))
    if not answer_text:
        raise WeatherQaServiceError("LLM response content is empty.")

    result = WeatherQaResponse(
        answerText=answer_text,
        speechText=_build_speech_text(answer_text),
    )
    logger.info(
        "[chatbot][weather-qa][%s] answer_done total_ms=%.1f length=%s",
        trace_id or "-",
        (time.perf_counter() - started_at) * 1000,
        len(answer_text),
    )
    return result


def _request_chat_completion(
    request_payload: WeatherQaRequest,
    trace_id: str | None = None,
) -> dict[str, object]:
    payload = {
        "model": settings.openai_weather_qa_model,
        "reasoning_effort": settings.openai_weather_qa_reasoning_effort,
        "max_completion_tokens": settings.openai_weather_qa_max_completion_tokens,
        "messages": _build_messages(request_payload),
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
            "[chatbot][weather-qa][%s] llm_http_done status=%s elapsed_ms=%.1f model=%s reasoning_effort=%s total_tokens=%s reasoning_tokens=%s",
            trace_id or "-",
            response.status_code,
            (time.perf_counter() - started_at) * 1000,
            settings.openai_weather_qa_model,
            settings.openai_weather_qa_reasoning_effort,
            usage.get("total_tokens") if isinstance(usage, dict) else "-",
            completion_details.get("reasoning_tokens", "-"),
        )
        return response_payload
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise WeatherQaServiceError(
            f"LLM HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise WeatherQaServiceError("LLM read timeout.") from exc
    except httpx.RequestError as exc:
        raise WeatherQaServiceError(
            f"LLM connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise WeatherQaServiceError("LLM returned malformed JSON payload.") from exc


def _build_messages(request_payload: WeatherQaRequest) -> list[dict[str, str]]:
    system_prompt = """
You answer Korean weather and climate follow-up questions for a screen-aware chatbot.

Use the provided weather payload as the grounding source when it exists.
If comparisonWeather exists, compare it against weather.
If no weather payload exists, answer only general weather/climate explanation questions from broad meteorological knowledge.
If the question depends on a current or previously viewed local weather state but no weather payload is provided, ask the user to first choose or query a region.

Rules:
- Answer in Korean.
- Do not hard-code fixed example answers.
- Do not invent current weather observations that are not in the payload.
- Keep the answer within 100 Korean characters including spaces.
- Use 1 to 2 short sentences.
- Mention the basis, such as "현재 관측값 기준" or "일반 기상 지식 기준", when helpful.
- Do not output JSON, markdown tables, or bullet lists.
""".strip()

    user_prompt = json.dumps(
        {
            "question": request_payload.question,
            "weather": _compact_weather(request_payload.weather),
            "comparisonWeather": _compact_weather(request_payload.comparisonWeather),
        },
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _compact_weather(weather: WeatherTodayPayload | None) -> dict[str, object] | None:
    if weather is None:
        return None

    return {
        "loc": weather.location.name or weather.location.country,
        "country": weather.location.country,
        "timezone": weather.location.timezone,
        "now": {
            "temp": weather.current.temperature,
            "feels": weather.current.apparentTemperature,
            "observedAt": weather.current.observedAt,
            "status": weather.weather.label,
        },
        "today": {
            "max": weather.temperature.max,
            "min": weather.temperature.min,
            "rainPct": weather.precipitationProbability,
            "rainMm": weather.precipitation,
            "uv": weather.uvIndex,
            "visibility": weather.visibility,
            "humidity": weather.humidity,
            "wind": weather.windSpeed,
            "sunrise": weather.sunTimes.sunrise if weather.sunTimes else None,
            "sunset": weather.sunTimes.sunset if weather.sunTimes else None,
        },
        "hours": [
            {
                "t": item.time,
                "temp": item.temperature,
                "rainPct": item.precipitationProbability,
                "rainMm": item.precipitation,
                "status": item.weather.label,
            }
            for item in weather.hourlyForecast[:8]
        ],
    }


def _extract_message_content(response_payload: dict[str, object]) -> str:
    choices = response_payload.get("choices")
    if not isinstance(choices, list) or not choices:
        raise WeatherQaServiceError("LLM response does not contain choices.")

    first_choice = choices[0]
    if not isinstance(first_choice, dict):
        raise WeatherQaServiceError("LLM response choice is invalid.")

    message = first_choice.get("message")
    if not isinstance(message, dict):
        raise WeatherQaServiceError("LLM response message is invalid.")

    refusal = message.get("refusal")
    if isinstance(refusal, str) and refusal.strip():
        raise WeatherQaServiceError(f"LLM refusal: {refusal.strip()}")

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

    raise WeatherQaServiceError("LLM response content is empty.")


def _cleanup_answer_text(content: str) -> str:
    normalized = content.strip()
    if normalized.startswith("```"):
        normalized = normalized.strip("`")
        if normalized.lower().startswith("text"):
            normalized = normalized[4:]
    normalized = normalized.strip().strip('"').strip("'")
    normalized = re.sub(r"\s+", " ", normalized).strip()
    return _limit_text(normalized, MAX_WEATHER_RESPONSE_CHARS)


def _build_speech_text(answer_text: str) -> str:
    compact = re.sub(r"\s+", " ", answer_text).strip()
    if len(compact) <= MAX_WEATHER_RESPONSE_CHARS:
        return compact
    sentence_match = re.match(
        rf"^(.{{1,{MAX_WEATHER_RESPONSE_CHARS}}}?[.!?。]|.{{1,{MAX_WEATHER_RESPONSE_CHARS}}}?다\.)",
        compact,
    )
    if sentence_match:
        return sentence_match.group(1).strip()
    return _limit_text(compact, MAX_WEATHER_RESPONSE_CHARS)


def _limit_text(text: str, max_chars: int) -> str:
    if len(text) <= max_chars:
        return text
    return text[: max_chars - 3].rstrip() + "..."
