import logging
import time

from fastapi import APIRouter, HTTPException, Request, Response

from app.chatbot.intent_service import (
    IntentParseRequest,
    IntentParseResult,
    IntentParseServiceError,
    parse_intent,
)
from app.chatbot.tts_service import (
    SpeechSynthesisRequest,
    SpeechSynthesisServiceError,
    synthesize_speech,
)
from app.chatbot.weather_speech_service import (
    WeatherSpeechSummaryRequest,
    WeatherSpeechSummaryResponse,
    WeatherSpeechSummaryServiceError,
    summarize_weather_speech,
)
from app.chatbot.weather_qa_service import (
    WeatherQaRequest,
    WeatherQaResponse,
    WeatherQaServiceError,
    answer_weather_question,
)
from app.chatbot.general_qa_service import (
    GeneralQaRequest,
    GeneralQaResponse,
    GeneralQaServiceError,
    answer_general_question,
)
from app.chatbot.issue_related_video_service import (
    IssueRelatedVideosRequest,
    IssueRelatedVideosResponse,
    find_issue_related_videos,
)
from app.chatbot.issue_country_perspective_service import (
    IssueCountryPerspectiveRequest,
    IssueCountryPerspectiveResponse,
    IssueCountryPerspectiveServiceError,
    answer_issue_country_perspective,
)
from app.core.config import settings

router = APIRouter(prefix="/chat", tags=["chat"])
logger = logging.getLogger("ai_service.chat")


@router.post("/intent-parse", response_model=IntentParseResult)
def parse_chat_intent(
    payload: IntentParseRequest,
    request: Request,
) -> IntentParseResult:
    trace_id = request.headers.get("x-chatbot-trace-id", "-")
    request_id = request.headers.get("x-request-id", "-")
    user_id = request.headers.get("x-user-id", "anonymous")
    request_type = request.headers.get("x-ai-request-type", "CHAT_INTENT_PARSE")
    started_at = time.perf_counter()
    logger.info(
        "[chatbot][ai][%s] endpoint_received request_id=%s user_id=%s request_type=%s message_length=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        len(payload.message),
    )
    try:
        result = parse_intent(payload, trace_id=trace_id)
    except IntentParseServiceError as exc:
        logger.warning(
            "[chatbot][ai][%s] endpoint_failed request_id=%s user_id=%s request_type=%s total_ms=%.1f detail=%s",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
            str(exc),
        )
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception(
            "[chatbot][ai][%s] endpoint_unexpected request_id=%s user_id=%s request_type=%s total_ms=%.1f",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
        )
        raise HTTPException(
            status_code=503,
            detail=f"Unexpected intent parse failure: {exc.__class__.__name__}",
        ) from exc

    if (
        result.confidence < settings.chat_intent_min_confidence
        or result.fallback_recommended
    ):
        result.fallback_recommended = True

    logger.info(
        "[chatbot][ai][%s] endpoint_completed request_id=%s user_id=%s request_type=%s total_ms=%.1f confidence=%.2f fallback=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        (time.perf_counter() - started_at) * 1000,
        result.confidence,
        result.fallback_recommended,
    )

    return result


@router.post("/speech")
def synthesize_chat_speech(
    payload: SpeechSynthesisRequest,
    request: Request,
) -> Response:
    trace_id = request.headers.get("x-chatbot-trace-id", "-")
    request_id = request.headers.get("x-request-id", "-")
    user_id = request.headers.get("x-user-id", "anonymous")
    request_type = request.headers.get("x-ai-request-type", "CHAT_TTS")
    started_at = time.perf_counter()
    logger.info(
        "[chatbot][tts][%s] endpoint_received request_id=%s user_id=%s request_type=%s input_length=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        len(payload.input),
    )

    try:
        audio, media_type = synthesize_speech(payload, trace_id=trace_id)
    except SpeechSynthesisServiceError as exc:
        logger.warning(
            "[chatbot][tts][%s] endpoint_failed request_id=%s user_id=%s request_type=%s total_ms=%.1f detail=%s",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
            str(exc),
        )
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception(
            "[chatbot][tts][%s] endpoint_unexpected request_id=%s user_id=%s request_type=%s total_ms=%.1f",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
        )
        raise HTTPException(
            status_code=503,
            detail=f"Unexpected speech synthesis failure: {exc.__class__.__name__}",
        ) from exc

    logger.info(
        "[chatbot][tts][%s] endpoint_completed request_id=%s user_id=%s request_type=%s total_ms=%.1f bytes=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        (time.perf_counter() - started_at) * 1000,
        len(audio),
    )

    return Response(content=audio, media_type=media_type)


@router.post("/weather-speech-summary", response_model=WeatherSpeechSummaryResponse)
def summarize_chat_weather_speech(
    payload: WeatherSpeechSummaryRequest,
    request: Request,
) -> WeatherSpeechSummaryResponse:
    trace_id = request.headers.get("x-chatbot-trace-id", "-")
    request_id = request.headers.get("x-request-id", "-")
    user_id = request.headers.get("x-user-id", "anonymous")
    request_type = request.headers.get("x-ai-request-type", "WEATHER_SPEECH_SUMMARY")
    started_at = time.perf_counter()
    location = payload.weather.location.name or payload.weather.location.country or "-"
    logger.info(
        "[chatbot][weather-speech][%s] endpoint_received request_id=%s user_id=%s request_type=%s location=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        location,
    )

    try:
        result = summarize_weather_speech(payload, trace_id=trace_id)
    except WeatherSpeechSummaryServiceError as exc:
        logger.warning(
            "[chatbot][weather-speech][%s] endpoint_failed request_id=%s user_id=%s request_type=%s total_ms=%.1f detail=%s",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
            str(exc),
        )
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception(
            "[chatbot][weather-speech][%s] endpoint_unexpected request_id=%s user_id=%s request_type=%s total_ms=%.1f",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
        )
        raise HTTPException(
            status_code=503,
            detail=f"Unexpected weather speech summary failure: {exc.__class__.__name__}",
        ) from exc

    logger.info(
        "[chatbot][weather-speech][%s] endpoint_completed request_id=%s user_id=%s request_type=%s total_ms=%.1f speech_length=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        (time.perf_counter() - started_at) * 1000,
        len(result.speechText),
    )
    return result


@router.post("/weather-qa", response_model=WeatherQaResponse)
def answer_chat_weather_question(
    payload: WeatherQaRequest,
    request: Request,
) -> WeatherQaResponse:
    trace_id = request.headers.get("x-chatbot-trace-id", "-")
    request_id = request.headers.get("x-request-id", "-")
    user_id = request.headers.get("x-user-id", "anonymous")
    request_type = request.headers.get("x-ai-request-type", "WEATHER_QA")
    started_at = time.perf_counter()
    logger.info(
        "[chatbot][weather-qa][%s] endpoint_received request_id=%s user_id=%s request_type=%s question_length=%s has_weather=%s has_comparison=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        len(payload.question),
        payload.weather is not None,
        payload.comparisonWeather is not None,
    )

    try:
        result = answer_weather_question(payload, trace_id=trace_id)
    except WeatherQaServiceError as exc:
        logger.warning(
            "[chatbot][weather-qa][%s] endpoint_failed request_id=%s user_id=%s request_type=%s total_ms=%.1f detail=%s",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
            str(exc),
        )
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception(
            "[chatbot][weather-qa][%s] endpoint_unexpected request_id=%s user_id=%s request_type=%s total_ms=%.1f",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
        )
        raise HTTPException(
            status_code=503,
            detail=f"Unexpected weather QA failure: {exc.__class__.__name__}",
        ) from exc

    logger.info(
        "[chatbot][weather-qa][%s] endpoint_completed request_id=%s user_id=%s request_type=%s total_ms=%.1f answer_length=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        (time.perf_counter() - started_at) * 1000,
        len(result.answerText),
    )
    return result


@router.post("/general-qa", response_model=GeneralQaResponse)
def answer_chat_general_question(
    payload: GeneralQaRequest,
    request: Request,
) -> GeneralQaResponse:
    trace_id = request.headers.get("x-chatbot-trace-id", "-")
    request_id = request.headers.get("x-request-id", "-")
    user_id = request.headers.get("x-user-id", "anonymous")
    request_type = request.headers.get("x-ai-request-type", "GENERAL_QA")
    started_at = time.perf_counter()
    logger.info(
        "[chatbot][general-qa][%s] endpoint_received request_id=%s user_id=%s request_type=%s question_length=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        len(payload.question),
    )

    try:
        result = answer_general_question(payload, trace_id=trace_id)
    except GeneralQaServiceError as exc:
        logger.warning(
            "[chatbot][general-qa][%s] endpoint_failed request_id=%s user_id=%s request_type=%s total_ms=%.1f detail=%s",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
            str(exc),
        )
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception(
            "[chatbot][general-qa][%s] endpoint_unexpected request_id=%s user_id=%s request_type=%s total_ms=%.1f",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
        )
        raise HTTPException(
            status_code=503,
            detail=f"Unexpected general QA failure: {exc.__class__.__name__}",
        ) from exc

    logger.info(
        "[chatbot][general-qa][%s] endpoint_completed request_id=%s user_id=%s request_type=%s total_ms=%.1f answer_length=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        (time.perf_counter() - started_at) * 1000,
        len(result.answerText),
    )
    return result


@router.post("/issue-related-videos", response_model=IssueRelatedVideosResponse)
def find_chat_issue_related_videos(
    payload: IssueRelatedVideosRequest,
    request: Request,
) -> IssueRelatedVideosResponse:
    trace_id = request.headers.get("x-chatbot-trace-id", "-")
    request_id = request.headers.get("x-request-id", "-")
    user_id = request.headers.get("x-user-id", "anonymous")
    request_type = request.headers.get("x-ai-request-type", "ISSUE_RELATED_VIDEOS")
    started_at = time.perf_counter()
    logger.info(
        "[chatbot][issue-videos][%s] endpoint_received request_id=%s user_id=%s request_type=%s issue_id=%s title_length=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        payload.issueId or "-",
        len(payload.issueTitle),
    )

    try:
        result = find_issue_related_videos(payload, trace_id=trace_id)
    except Exception as exc:
        logger.warning(
            "[chatbot][issue-videos][%s] endpoint_failed request_id=%s user_id=%s request_type=%s total_ms=%.1f error=%s",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
            exc.__class__.__name__,
        )
        return IssueRelatedVideosResponse(videos=[], source="youtube-llm-filter-v1")

    logger.info(
        "[chatbot][issue-videos][%s] endpoint_completed request_id=%s user_id=%s request_type=%s total_ms=%.1f videos=%s selected_videos=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        (time.perf_counter() - started_at) * 1000,
        len(result.videos),
        [
            {
                "videoId": video.videoId,
                "title": video.title[:80],
                "channel": video.channelTitle[:40],
                "score": round(float(video.relevanceScore), 3),
                "url": video.url,
            }
            for video in result.videos
        ],
    )
    return result


@router.post(
    "/issue-country-perspective",
    response_model=IssueCountryPerspectiveResponse,
)
def answer_chat_issue_country_perspective(
    payload: IssueCountryPerspectiveRequest,
    request: Request,
) -> IssueCountryPerspectiveResponse:
    trace_id = request.headers.get("x-chatbot-trace-id", "-")
    request_id = request.headers.get("x-request-id", "-")
    user_id = request.headers.get("x-user-id", "anonymous")
    request_type = request.headers.get(
        "x-ai-request-type",
        "ISSUE_COUNTRY_PERSPECTIVE",
    )
    started_at = time.perf_counter()
    logger.info(
        "[chatbot][issue-country-perspective][%s] endpoint_received request_id=%s user_id=%s request_type=%s issue_id=%s target_country=%s target_country_name=%s title_length=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        payload.issueId or "-",
        payload.targetCountry.code,
        payload.targetCountry.name,
        len(payload.issueTitle),
    )

    try:
        result = answer_issue_country_perspective(payload, trace_id=trace_id)
    except IssueCountryPerspectiveServiceError as exc:
        logger.warning(
            "[chatbot][issue-country-perspective][%s] endpoint_failed request_id=%s user_id=%s request_type=%s total_ms=%.1f detail=%s",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
            str(exc),
        )
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception(
            "[chatbot][issue-country-perspective][%s] endpoint_unexpected request_id=%s user_id=%s request_type=%s total_ms=%.1f",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
        )
        raise HTTPException(
            status_code=503,
            detail=f"Unexpected issue country perspective failure: {exc.__class__.__name__}",
        ) from exc

    logger.info(
        "[chatbot][issue-country-perspective][%s] endpoint_completed request_id=%s user_id=%s request_type=%s total_ms=%.1f sources=%s answer_length=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        (time.perf_counter() - started_at) * 1000,
        len(result.sources),
        len(result.answerText),
    )
    return result
