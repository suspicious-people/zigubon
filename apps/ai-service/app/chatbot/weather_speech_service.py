from __future__ import annotations

import hashlib
import json
import logging
import re
import time
from uuid import uuid4

import httpx
from pydantic import BaseModel, Field
from redis.exceptions import RedisError

from app.core.config import settings
from app.db.redis import get_redis_client

logger = logging.getLogger("ai_service.chatbot.weather_speech")


class WeatherLocationPayload(BaseModel):
    name: str | None = None
    country: str | None = None
    latitude: float
    longitude: float
    timezone: str | None = None


class WeatherStatusPayload(BaseModel):
    code: int
    key: str
    label: str
    icon: str


class CurrentWeatherPayload(BaseModel):
    temperature: float
    apparentTemperature: float
    observedAt: str | None = None


class TodayTemperaturePayload(BaseModel):
    max: float
    min: float


class SunTimesPayload(BaseModel):
    sunrise: str | None = None
    sunset: str | None = None


class HourlyForecastPayload(BaseModel):
    time: str | None = None
    temperature: float
    precipitationProbability: float
    precipitation: float
    weather: WeatherStatusPayload


class WeatherTodayPayload(BaseModel):
    location: WeatherLocationPayload
    current: CurrentWeatherPayload
    temperature: TodayTemperaturePayload
    weather: WeatherStatusPayload
    precipitationProbability: float
    humidity: float
    precipitation: float
    uvIndex: float = 0
    visibility: float = 0
    windSpeed: float
    sunTimes: SunTimesPayload | None = None
    hourlyForecast: list[HourlyForecastPayload] = Field(default_factory=list)


class WeatherSpeechSummaryRequest(BaseModel):
    weather: WeatherTodayPayload


class WeatherSpeechSummaryResponse(BaseModel):
    speechText: str


class WeatherSpeechSummaryServiceError(RuntimeError):
    """Raised when the weather speech summary service cannot return text."""


def summarize_weather_speech(
    request_payload: WeatherSpeechSummaryRequest,
    trace_id: str | None = None,
) -> WeatherSpeechSummaryResponse:
    started_at = time.perf_counter()
    if settings.llm_provider.lower() == "stub":
        raise WeatherSpeechSummaryServiceError("LLM provider is set to stub.")

    if not settings.gms_key.strip():
        raise WeatherSpeechSummaryServiceError("GMS_KEY is not configured.")

    cached_result = _get_cached_weather_speech(request_payload, trace_id=trace_id)
    if cached_result:
        logger.info(
            "[chatbot][weather-speech][%s] summary_cache_hit total_ms=%.1f length=%s",
            trace_id or "-",
            (time.perf_counter() - started_at) * 1000,
            len(cached_result.speechText),
        )
        return cached_result

    response_payload = _request_chat_completion(request_payload, trace_id=trace_id)
    speech_text = _cleanup_speech_text(
        _extract_message_content(response_payload, allow_empty=True)
    )
    if not speech_text:
        speech_text = _build_fallback_speech_text(request_payload.weather)
        logger.warning(
            "[chatbot][weather-speech][%s] empty_llm_content_fallback length=%s",
            trace_id or "-",
            len(speech_text),
        )

    result = WeatherSpeechSummaryResponse(speechText=speech_text)
    _set_cached_weather_speech(request_payload, result, trace_id=trace_id)
    logger.info(
        "[chatbot][weather-speech][%s] summarize_done total_ms=%.1f length=%s",
        trace_id or "-",
        (time.perf_counter() - started_at) * 1000,
        len(speech_text),
    )
    return result


def _get_cached_weather_speech(
    request_payload: WeatherSpeechSummaryRequest,
    trace_id: str | None = None,
) -> WeatherSpeechSummaryResponse | None:
    if not settings.weather_speech_cache_enabled:
        return None

    cache_key = _build_weather_speech_cache_key(request_payload)
    started_at = time.perf_counter()
    try:
        cached_payload = get_redis_client().get(cache_key)
    except RedisError as exc:
        logger.warning(
            "[chatbot][weather-speech][%s] summary_cache_get_failed elapsed_ms=%.1f error=%s",
            trace_id or "-",
            (time.perf_counter() - started_at) * 1000,
            exc.__class__.__name__,
        )
        return None

    if not cached_payload:
        logger.info(
            "[chatbot][weather-speech][%s] summary_cache_miss elapsed_ms=%.1f",
            trace_id or "-",
            (time.perf_counter() - started_at) * 1000,
        )
        return None

    try:
        return WeatherSpeechSummaryResponse.model_validate_json(cached_payload)
    except ValueError:
        try:
            get_redis_client().delete(cache_key)
        except RedisError:
            pass
        return None


def _set_cached_weather_speech(
    request_payload: WeatherSpeechSummaryRequest,
    result: WeatherSpeechSummaryResponse,
    trace_id: str | None = None,
) -> None:
    if not settings.weather_speech_cache_enabled:
        return

    cache_key = _build_weather_speech_cache_key(request_payload)
    started_at = time.perf_counter()
    try:
        get_redis_client().setex(
            cache_key,
            settings.weather_speech_cache_ttl_seconds,
            result.model_dump_json(),
        )
        logger.info(
            "[chatbot][weather-speech][%s] summary_cache_set_done elapsed_ms=%.1f ttl=%s",
            trace_id or "-",
            (time.perf_counter() - started_at) * 1000,
            settings.weather_speech_cache_ttl_seconds,
        )
    except RedisError as exc:
        logger.warning(
            "[chatbot][weather-speech][%s] summary_cache_set_failed elapsed_ms=%.1f error=%s",
            trace_id or "-",
            (time.perf_counter() - started_at) * 1000,
            exc.__class__.__name__,
        )


def _build_weather_speech_cache_key(
    request_payload: WeatherSpeechSummaryRequest,
) -> str:
    payload = {
        "version": settings.weather_speech_cache_version,
        "model": settings.openai_weather_speech_model,
        "weather": _compact_weather(request_payload.weather),
    }
    serialized = json.dumps(payload, ensure_ascii=False, sort_keys=True)
    digest = hashlib.sha256(serialized.encode("utf-8")).hexdigest()
    return f"chat:weather-speech:{settings.weather_speech_cache_version}:{digest}"


def _request_chat_completion(
    request_payload: WeatherSpeechSummaryRequest,
    trace_id: str | None = None,
) -> dict[str, object]:
    payload = {
        "model": settings.openai_weather_speech_model,
        "reasoning_effort": settings.openai_weather_speech_reasoning_effort,
        "max_completion_tokens": settings.openai_weather_speech_max_completion_tokens,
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
            "[chatbot][weather-speech][%s] llm_http_done status=%s elapsed_ms=%.1f model=%s reasoning_effort=%s total_tokens=%s reasoning_tokens=%s",
            trace_id or "-",
            response.status_code,
            (time.perf_counter() - started_at) * 1000,
            settings.openai_weather_speech_model,
            settings.openai_weather_speech_reasoning_effort,
            usage.get("total_tokens") if isinstance(usage, dict) else "-",
            completion_details.get("reasoning_tokens", "-"),
        )
        return response_payload
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise WeatherSpeechSummaryServiceError(
            f"LLM HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise WeatherSpeechSummaryServiceError("LLM read timeout.") from exc
    except httpx.RequestError as exc:
        raise WeatherSpeechSummaryServiceError(
            f"LLM connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise WeatherSpeechSummaryServiceError(
            "LLM returned malformed JSON payload."
        ) from exc


def _build_messages(
    request_payload: WeatherSpeechSummaryRequest,
) -> list[dict[str, str]]:
    system_prompt = (
        "한국어 음성비서의 짧은 날씨 브리핑만 출력하세요. "
        "2~3문장으로 자연스럽게 말하세요. "
        "순서는 날씨 상태, 기온과 체감/강수/바람 중 중요한 정보, 옷차림이나 준비물 조언입니다. "
        "마크다운, JSON, 라벨, 출처, 괄호, 이모지는 쓰지 마세요. "
        "지역명은 첫 문장에만 자연스럽게 쓰고 반복하지 마세요. "
        "예: 오늘 서울은 구름이 많고 선선한 봄 날씨입니다. "
        "오후 기온은 약 21도이고, 강수확률은 30퍼센트 정도라 큰비 걱정은 크지 않아 보입니다. "
        "얇은 겉옷 하나 정도면 무난해요."
    )

    user_prompt = json.dumps(_compact_weather(request_payload.weather), ensure_ascii=False)
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _compact_weather(weather: WeatherTodayPayload) -> dict[str, object]:
    return {
        "loc": weather.location.name or weather.location.country,
        "country": weather.location.country,
        "now": {
            "temp": weather.current.temperature,
            "feels": weather.current.apparentTemperature,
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
        },
        "hours": [
            {
                "t": item.time,
                "temp": item.temperature,
                "rainPct": item.precipitationProbability,
                "status": item.weather.label,
            }
            for item in weather.hourlyForecast[:4]
        ],
    }


def _extract_message_content(
    response_payload: dict[str, object],
    allow_empty: bool = False,
) -> str:
    choices = response_payload.get("choices")
    if not isinstance(choices, list) or not choices:
        raise WeatherSpeechSummaryServiceError("LLM response does not contain choices.")

    first_choice = choices[0]
    if not isinstance(first_choice, dict):
        raise WeatherSpeechSummaryServiceError("LLM response choice is invalid.")

    message = first_choice.get("message")
    if not isinstance(message, dict):
        raise WeatherSpeechSummaryServiceError("LLM response message is invalid.")

    refusal = message.get("refusal")
    if isinstance(refusal, str) and refusal.strip():
        raise WeatherSpeechSummaryServiceError(f"LLM refusal: {refusal.strip()}")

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

    if allow_empty:
        return ""
    raise WeatherSpeechSummaryServiceError("LLM response content is empty.")


def _build_fallback_speech_text(weather: WeatherTodayPayload) -> str:
    location = weather.location.name or weather.location.country or "해당 지역"
    status = weather.weather.label or "날씨"
    temperature = round(weather.current.temperature)
    feels_like = round(weather.current.apparentTemperature)
    max_temperature = round(weather.temperature.max)
    min_temperature = round(weather.temperature.min)
    rain_probability = round(weather.precipitationProbability)
    wind_speed = round(weather.windSpeed)

    if rain_probability >= 50:
        return (
            f"오늘 {location}은 {status}이고 기온은 약 {temperature}도입니다. "
            f"최고 기온은 {max_temperature}도, 최저 기온은 {min_temperature}도이고 강수확률은 {rain_probability}퍼센트입니다. "
            "외출하신다면 작은 우산을 챙기는 게 좋겠습니다."
        )

    if abs(temperature - feels_like) >= 3:
        return (
            f"오늘 {location}은 {status}이고 기온은 약 {temperature}도입니다. "
            f"체감온도는 {feels_like}도라 실제로는 조금 다르게 느껴질 수 있고, 강수확률은 {rain_probability}퍼센트 정도입니다. "
            "얇은 겉옷을 하나 챙기면 무난하겠습니다."
        )

    if wind_speed >= 20:
        return (
            f"오늘 {location}은 {status}이고 기온은 약 {temperature}도입니다. "
            f"강수확률은 {rain_probability}퍼센트 정도지만 바람이 초속 {wind_speed}미터로 다소 강한 편입니다. "
            "바람을 막을 수 있는 겉옷을 챙기면 좋겠습니다."
        )

    return (
        f"오늘 {location}은 {status}이고 기온은 약 {temperature}도입니다. "
        f"최고 기온은 {max_temperature}도, 강수확률은 {rain_probability}퍼센트 정도입니다. "
        "가벼운 외출에는 큰 불편이 없겠습니다."
    )


def _cleanup_speech_text(content: str) -> str:
    normalized = content.strip()
    if normalized.startswith("```"):
        normalized = normalized.strip("`")
        if normalized.lower().startswith("text"):
            normalized = normalized[4:]
    normalized = normalized.strip().strip('"').strip("'")
    normalized = re.sub(r"\s+", " ", normalized)
    if len(normalized) <= 180:
        return normalized
    sentence_match = re.match(r"^(.{1,180}?[.!?。]|.{1,180}?다\.)", normalized)
    if sentence_match:
        return sentence_match.group(1).strip()
    return normalized[:180].rstrip() + "..."
