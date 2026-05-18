from __future__ import annotations

import hashlib
import json
import logging
import re
from pathlib import Path
import time
from uuid import uuid4

import httpx
from pydantic import BaseModel, Field, field_validator

from app.core.config import settings

logger = logging.getLogger("ai_service.chatbot.tts")


class SpeechSynthesisRequest(BaseModel):
    input: str = Field(min_length=1)
    provider: str | None = None
    model: str | None = None
    voice: str | None = None
    response_format: str | None = None
    instructions: str | None = None

    @field_validator("input", mode="before")
    @classmethod
    def normalize_input(cls, value: str) -> str:
        if not isinstance(value, str):
            return value
        return value.strip()

    @field_validator("provider", "model", "voice", "response_format", "instructions", mode="before")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            return value
        normalized = value.strip()
        return normalized or None


class SpeechSynthesisServiceError(RuntimeError):
    """Raised when speech synthesis cannot return audio."""


def synthesize_speech(
    request_payload: SpeechSynthesisRequest,
    trace_id: str | None = None,
) -> tuple[bytes, str]:
    started_at = time.perf_counter()
    if len(request_payload.input) > settings.openai_tts_max_input_chars:
        raise SpeechSynthesisServiceError("TTS input is too long.")

    provider = _normalize_provider(request_payload.provider or settings.tts_provider)
    if provider == "elevenlabs":
        return _synthesize_elevenlabs(request_payload, started_at, trace_id=trace_id)

    return _synthesize_openai(request_payload, started_at, trace_id=trace_id)


def _synthesize_openai(
    request_payload: SpeechSynthesisRequest,
    started_at: float,
    trace_id: str | None = None,
) -> tuple[bytes, str]:
    response_format = (
        request_payload.response_format or settings.openai_tts_response_format
    )
    payload = {
        "provider": "openai",
        "model": request_payload.model or settings.openai_tts_model,
        "input": request_payload.input,
        "voice": request_payload.voice or settings.openai_tts_voice,
        "response_format": response_format,
    }
    instructions = request_payload.instructions or settings.openai_tts_instructions
    if instructions:
        payload["instructions"] = instructions

    media_type = _media_type_for_response_format(response_format)
    cache_path = _build_cache_path(payload)
    if cache_path:
        cached_audio = _read_cached_audio(cache_path, trace_id=trace_id)
        if cached_audio:
            elapsed_ms = (time.perf_counter() - started_at) * 1000
            logger.info(
                "[chatbot][tts][%s] speech_cache_hit elapsed_ms=%.1f model=%s voice=%s format=%s bytes=%s",
                trace_id or "-",
                elapsed_ms,
                payload["model"],
                payload["voice"],
                response_format,
                len(cached_audio),
            )
            return cached_audio, media_type

    if not settings.gms_key.strip():
        raise SpeechSynthesisServiceError("GMS_KEY is not configured.")

    client_request_id = trace_id or str(uuid4())
    try:
        with httpx.Client(
            timeout=settings.openai_tts_timeout_seconds,
            follow_redirects=True,
        ) as client:
            response = client.post(
                settings.gms_speech_url,
                json=payload,
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {settings.gms_key}",
                    "X-Client-Request-Id": client_request_id,
                    "Connection": "close",
                },
            )

        response.raise_for_status()
        audio = response.content
        if not audio:
            raise SpeechSynthesisServiceError("TTS returned empty audio.")

        if cache_path:
            _write_cached_audio(cache_path, audio, trace_id=trace_id)

        elapsed_ms = (time.perf_counter() - started_at) * 1000
        logger.info(
            "[chatbot][tts][%s] speech_http_done status=%s elapsed_ms=%.1f model=%s voice=%s format=%s bytes=%s",
            trace_id or "-",
            response.status_code,
            elapsed_ms,
            payload["model"],
            payload["voice"],
            response_format,
            len(audio),
        )
        return audio, media_type
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise SpeechSynthesisServiceError(
            f"TTS HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise SpeechSynthesisServiceError("TTS read timeout.") from exc
    except httpx.RequestError as exc:
        raise SpeechSynthesisServiceError(
            f"TTS connection error: {exc.__class__.__name__}"
        ) from exc


def _synthesize_elevenlabs(
    request_payload: SpeechSynthesisRequest,
    started_at: float,
    trace_id: str | None = None,
) -> tuple[bytes, str]:
    if not settings.elevenlabs_api_key.strip():
        raise SpeechSynthesisServiceError("ELEVENLABS_API_KEY is not configured.")

    voice_reference = _resolve_configured_elevenlabs_voice_reference(
        request_payload.voice
    )
    if not voice_reference:
        raise SpeechSynthesisServiceError(
            "ElevenLabs voice is required. Send a voice id from the backend voice settings."
        )

    voice_id = _resolve_elevenlabs_voice_id(voice_reference, trace_id=trace_id)
    response_format = (
        request_payload.response_format or settings.elevenlabs_output_format
    )
    model_id = request_payload.model or settings.elevenlabs_model_id
    body: dict[str, object] = {
        "text": request_payload.input,
        "model_id": model_id,
        "apply_text_normalization": settings.elevenlabs_apply_text_normalization,
    }
    if settings.elevenlabs_language_code:
        body["language_code"] = settings.elevenlabs_language_code

    voice_settings = _build_elevenlabs_voice_settings()
    if voice_settings:
        body["voice_settings"] = voice_settings

    cache_payload = {
        "provider": "elevenlabs",
        "model": model_id,
        "input": request_payload.input,
        "voice": voice_id,
        "response_format": response_format,
        "voice_settings": json.dumps(voice_settings, sort_keys=True),
        "language_code": settings.elevenlabs_language_code,
    }
    media_type = _media_type_for_response_format(response_format)
    cache_path = _build_cache_path(cache_payload)
    if cache_path:
        cached_audio = _read_cached_audio(cache_path, trace_id=trace_id)
        if cached_audio:
            elapsed_ms = (time.perf_counter() - started_at) * 1000
            logger.info(
                "[chatbot][tts][%s] speech_cache_hit elapsed_ms=%.1f provider=elevenlabs model=%s voice=%s format=%s bytes=%s",
                trace_id or "-",
                elapsed_ms,
                model_id,
                voice_id,
                response_format,
                len(cached_audio),
            )
            return cached_audio, media_type

    base_url = settings.elevenlabs_base_url.rstrip("/")
    url = f"{base_url}/v1/text-to-speech/{voice_id}"
    client_request_id = trace_id or str(uuid4())
    try:
        with httpx.Client(
            timeout=settings.openai_tts_timeout_seconds,
            follow_redirects=True,
        ) as client:
            response = client.post(
                url,
                params={"output_format": response_format},
                json=body,
                headers={
                    "Content-Type": "application/json",
                    "xi-api-key": settings.elevenlabs_api_key,
                    "X-Client-Request-Id": client_request_id,
                    "Connection": "close",
                },
            )

        response.raise_for_status()
        audio = response.content
        if not audio:
            raise SpeechSynthesisServiceError("ElevenLabs TTS returned empty audio.")

        if cache_path:
            _write_cached_audio(cache_path, audio, trace_id=trace_id)

        elapsed_ms = (time.perf_counter() - started_at) * 1000
        response_media_type = response.headers.get("content-type") or media_type
        logger.info(
            "[chatbot][tts][%s] speech_http_done status=%s elapsed_ms=%.1f provider=elevenlabs model=%s voice=%s format=%s bytes=%s",
            trace_id or "-",
            response.status_code,
            elapsed_ms,
            model_id,
            voice_id,
            response_format,
            len(audio),
        )
        return audio, response_media_type
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise SpeechSynthesisServiceError(
            f"ElevenLabs TTS HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise SpeechSynthesisServiceError("ElevenLabs TTS read timeout.") from exc
    except httpx.RequestError as exc:
        raise SpeechSynthesisServiceError(
            f"ElevenLabs TTS connection error: {exc.__class__.__name__}"
        ) from exc


def _resolve_configured_elevenlabs_voice_reference(requested_voice: str | None) -> str:
    return (requested_voice or "").strip()


def _build_elevenlabs_voice_settings() -> dict[str, object]:
    voice_settings: dict[str, object] = {}
    if settings.elevenlabs_stability is not None:
        voice_settings["stability"] = settings.elevenlabs_stability
    if settings.elevenlabs_similarity_boost is not None:
        voice_settings["similarity_boost"] = settings.elevenlabs_similarity_boost
    if settings.elevenlabs_style is not None:
        voice_settings["style"] = settings.elevenlabs_style
    if settings.elevenlabs_speed is not None:
        voice_settings["speed"] = settings.elevenlabs_speed
    if settings.elevenlabs_use_speaker_boost:
        voice_settings["use_speaker_boost"] = True
    return voice_settings


def _resolve_elevenlabs_voice_id(
    voice_reference: str,
    trace_id: str | None = None,
) -> str:
    normalized_reference = voice_reference.strip()
    if not normalized_reference:
        raise SpeechSynthesisServiceError(
            "ElevenLabs voice is required. Send a voice id from the backend voice settings."
        )

    if _looks_like_elevenlabs_voice_id(normalized_reference):
        logger.info(
            "[chatbot][tts][%s] elevenlabs_voice_id_configured voice_id=%s",
            trace_id or "-",
            normalized_reference,
        )
        return normalized_reference

    base_url = settings.elevenlabs_base_url.rstrip("/")
    started_at = time.perf_counter()
    try:
        with httpx.Client(
            timeout=settings.openai_tts_timeout_seconds,
            follow_redirects=True,
        ) as client:
            response = client.get(
                f"{base_url}/v1/voices",
                headers={
                    "xi-api-key": settings.elevenlabs_api_key,
                    "Connection": "close",
                },
            )

        response.raise_for_status()
        payload = response.json()
        voices = payload.get("voices")
        if not isinstance(voices, list):
            raise SpeechSynthesisServiceError("ElevenLabs voices response is invalid.")

        target = _normalize_voice_name(normalized_reference)
        for voice in voices:
            if not isinstance(voice, dict):
                continue
            voice_name = voice.get("name")
            voice_id = voice.get("voice_id")
            if not isinstance(voice_name, str) or not isinstance(voice_id, str):
                continue
            if _normalize_voice_name(voice_name) == target:
                logger.info(
                    "[chatbot][tts][%s] elevenlabs_voice_resolved elapsed_ms=%.1f name=%s voice_id=%s",
                    trace_id or "-",
                    (time.perf_counter() - started_at) * 1000,
                    voice_name,
                    voice_id,
                )
                return voice_id

        raise SpeechSynthesisServiceError(
            f"ElevenLabs voice not found: {normalized_reference}"
        )
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise SpeechSynthesisServiceError(
            "ElevenLabs voices HTTP error: "
            f"{exc.response.status_code} {error_body}. "
            "Send a direct ElevenLabs voice id from the backend voice settings if the API key cannot read voices."
        ) from exc
    except httpx.ReadTimeout as exc:
        raise SpeechSynthesisServiceError("ElevenLabs voices read timeout.") from exc
    except httpx.RequestError as exc:
        raise SpeechSynthesisServiceError(
            f"ElevenLabs voices connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise SpeechSynthesisServiceError(
            "ElevenLabs voices returned malformed JSON payload."
        ) from exc


def _looks_like_elevenlabs_voice_id(value: str) -> bool:
    return bool(re.fullmatch(r"[A-Za-z0-9_-]{16,}", value))


def _normalize_voice_name(value: str) -> str:
    return " ".join(value.strip().casefold().split())


def _build_cache_path(payload: dict[str, str]) -> Path | None:
    if not settings.openai_tts_cache_enabled:
        return None

    response_format = payload["response_format"]
    voice_segment = _cache_path_segment(payload["voice"])
    cache_payload = {
        "version": settings.openai_tts_cache_version,
        "provider": payload.get("provider", "openai"),
        "model": payload["model"],
        "voice": payload["voice"],
        "response_format": response_format,
        "instructions": payload.get("instructions"),
        "voice_settings": payload.get("voice_settings"),
        "language_code": payload.get("language_code"),
        "input": _normalize_cache_text(payload["input"]),
    }
    serialized = json.dumps(cache_payload, ensure_ascii=False, sort_keys=True)
    digest = hashlib.sha256(serialized.encode("utf-8")).hexdigest()
    extension = _extension_for_response_format(response_format)
    return (
        Path(settings.openai_tts_cache_dir)
        / settings.openai_tts_cache_version
        / response_format
        / voice_segment
        / f"{digest}.{extension}"
    )


def _cache_path_segment(value: str) -> str:
    normalized = value.strip() or "default"
    return re.sub(r"[^A-Za-z0-9._-]", "_", normalized)


def _normalize_provider(value: str) -> str:
    normalized = value.strip().lower()
    if normalized in {"elevenlabs", "eleven_labs"}:
        return "elevenlabs"
    return "openai"


def _media_type_for_response_format(response_format: str) -> str:
    normalized = response_format.lower()
    if normalized.startswith("mp3"):
        return "audio/mpeg"
    if normalized.startswith("wav"):
        return "audio/wav"
    if normalized.startswith("pcm"):
        return "audio/pcm"
    if normalized.startswith("ulaw"):
        return "audio/basic"
    if normalized == "opus":
        return "audio/opus"
    if normalized == "aac":
        return "audio/aac"
    if normalized == "flac":
        return "audio/flac"
    return "audio/mpeg"


def _extension_for_response_format(response_format: str) -> str:
    normalized = response_format.lower()
    if normalized.startswith("mp3"):
        return "mp3"
    if normalized.startswith("wav"):
        return "wav"
    if normalized.startswith("pcm"):
        return "pcm"
    return normalized


def _normalize_cache_text(value: str) -> str:
    return " ".join(value.strip().split())


def _read_cached_audio(cache_path: Path, trace_id: str | None = None) -> bytes | None:
    try:
        if not cache_path.is_file():
            return None
        audio = cache_path.read_bytes()
        return audio or None
    except OSError as exc:
        logger.warning(
            "[chatbot][tts][%s] speech_cache_read_failed error=%s",
            trace_id or "-",
            exc.__class__.__name__,
        )
        return None


def _write_cached_audio(
    cache_path: Path,
    audio: bytes,
    trace_id: str | None = None,
) -> None:
    try:
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        temp_path = cache_path.with_suffix(f"{cache_path.suffix}.{uuid4().hex}.tmp")
        temp_path.write_bytes(audio)
        temp_path.replace(cache_path)
        logger.info(
            "[chatbot][tts][%s] speech_cache_write_done path=%s bytes=%s",
            trace_id or "-",
            cache_path,
            len(audio),
        )
    except OSError as exc:
        logger.warning(
            "[chatbot][tts][%s] speech_cache_write_failed error=%s",
            trace_id or "-",
            exc.__class__.__name__,
        )
