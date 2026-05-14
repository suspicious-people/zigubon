from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from html import unescape
import json
import logging
import re
import time
from uuid import uuid4

import httpx
from pydantic import BaseModel, Field, field_validator

from app.core.config import settings

logger = logging.getLogger("ai_service.chatbot.issue_related_videos")

MIN_RELEVANCE_SCORE = 0.7
MAX_RETURNED_VIDEOS = 10
MAX_QUERY_COUNT = 4
SOURCE_NAME = "youtube-llm-filter-v1"

GENERIC_QUERY_TOKENS = {
    "뉴스",
    "속보",
    "영상",
    "관련",
    "이슈",
    "정리",
    "분석",
    "news",
    "latest",
    "update",
    "updates",
    "explained",
    "live",
    "today",
}


class IssueVideoSource(BaseModel):
    title: str | None = None
    url: str | None = None
    sourceName: str | None = None
    publishedAt: str | None = None

    @field_validator("*", mode="before")
    @classmethod
    def normalize_optional_text(cls, value: object) -> object:
        if not isinstance(value, str):
            return value
        normalized = value.strip()
        return normalized or None


class IssueRelatedVideosRequest(BaseModel):
    countryCode: str | None = None
    issueId: str | None = None
    issueTitle: str
    issueSummary: str | None = None
    issueBackground: str | None = None
    question: str | None = None
    sources: list[IssueVideoSource] = Field(default_factory=list)

    @field_validator("issueTitle", mode="before")
    @classmethod
    def normalize_issue_title(cls, value: object) -> str:
        if not isinstance(value, str):
            raise ValueError("issueTitle is required")
        normalized = _normalize_space(value)
        if not normalized:
            raise ValueError("issueTitle is required")
        return normalized

    @field_validator(
        "countryCode",
        "issueId",
        "issueSummary",
        "issueBackground",
        "question",
        mode="before",
    )
    @classmethod
    def normalize_optional_text(cls, value: object) -> object:
        if not isinstance(value, str):
            return value
        normalized = _normalize_space(value)
        return normalized or None


class RelatedIssueVideo(BaseModel):
    videoId: str
    title: str
    channelTitle: str
    description: str | None = None
    publishedAt: str | None = None
    thumbnailUrl: str | None = None
    url: str
    embedUrl: str
    relevanceScore: float
    reason: str

    @field_validator("relevanceScore", mode="before")
    @classmethod
    def clamp_relevance_score(cls, value: object) -> float:
        try:
            parsed = float(value)
        except (TypeError, ValueError):
            return 0.0
        return max(0.0, min(1.0, parsed))


class IssueRelatedVideosResponse(BaseModel):
    videos: list[RelatedIssueVideo] = Field(default_factory=list)
    source: str = SOURCE_NAME
    query: str | None = None


class IssueRelatedVideoServiceError(RuntimeError):
    """Raised when related video lookup cannot be completed."""


@dataclass(frozen=True)
class CandidateVideo:
    videoId: str
    title: str
    channelTitle: str
    description: str | None
    publishedAt: str | None
    thumbnailUrl: str | None
    url: str
    embedUrl: str
    query: str


def find_issue_related_videos(
    request_payload: IssueRelatedVideosRequest,
    trace_id: str | None = None,
) -> IssueRelatedVideosResponse:
    started_at = time.perf_counter()
    queries = _build_search_queries(request_payload)
    candidates = _search_youtube_videos_with_fallbacks(queries, trace_id=trace_id)
    if not candidates:
        logger.info(
            "[chatbot][issue-videos][%s] no_youtube_candidates total_ms=%.1f queries=%s",
            trace_id or "-",
            (time.perf_counter() - started_at) * 1000,
            queries,
        )
        return IssueRelatedVideosResponse(
            videos=[],
            query=queries[0] if queries else None,
        )

    selected_videos = _filter_or_fallback_videos(
        request_payload,
        candidates,
        trace_id=trace_id,
    )
    logger.info(
        "[chatbot][issue-videos][%s] related_video_lookup_done total_ms=%.1f candidates=%s selected=%s queries=%s",
        trace_id or "-",
        (time.perf_counter() - started_at) * 1000,
        len(candidates),
        len(selected_videos),
        queries,
    )
    return IssueRelatedVideosResponse(
        videos=selected_videos,
        query=queries[0],
    )


def _filter_or_fallback_videos(
    request_payload: IssueRelatedVideosRequest,
    candidates: list[CandidateVideo],
    trace_id: str | None = None,
) -> list[RelatedIssueVideo]:
    if settings.llm_provider.lower() == "stub" or not settings.gms_key.strip():
        logger.info(
            "[chatbot][issue-videos][%s] llm_filter_skipped provider=%s has_key=%s",
            trace_id or "-",
            settings.llm_provider,
            bool(settings.gms_key.strip()),
        )
        return _select_keyword_fallback_videos(request_payload, candidates)

    try:
        response_payload = _request_video_filter(
            request_payload,
            candidates,
            trace_id=trace_id,
        )
        parsed = _parse_filter_response(_extract_message_content(response_payload))
        selected = _select_filtered_videos(parsed, candidates)
        if selected:
            return selected
        logger.info(
            "[chatbot][issue-videos][%s] llm_filter_empty using_keyword_fallback",
            trace_id or "-",
        )
    except IssueRelatedVideoServiceError:
        logger.warning(
            "[chatbot][issue-videos][%s] llm_filter_failed using_keyword_fallback",
            trace_id or "-",
            exc_info=True,
        )

    return _select_keyword_fallback_videos(request_payload, candidates)


def _build_search_queries(request_payload: IssueRelatedVideosRequest) -> list[str]:
    cleaned_title = _clean_query_part(request_payload.issueTitle)
    issue_terms = _extract_query_terms(cleaned_title)
    queries: list[str] = []

    if cleaned_title:
        queries.append(cleaned_title)
        queries.append(f"{cleaned_title} 뉴스")
        queries.append(f"{cleaned_title} news")

    compact_terms = " ".join(issue_terms[:5])
    if compact_terms and compact_terms != cleaned_title:
        queries.append(f"{compact_terms} news")

    return _dedupe_queries(queries)[:MAX_QUERY_COUNT]


def _clean_query_part(value: str | None) -> str:
    if not value:
        return ""
    normalized = _strip_quoted_noise(_normalize_space(value))
    normalized = re.sub(r"[|｜·•]+", " ", normalized)
    normalized = re.sub(r"\s+", " ", normalized).strip(" -_")
    return normalized[:120]


def _strip_quoted_noise(value: str) -> str:
    normalized = re.sub(r"^[\"'“”‘’]+|[\"'“”‘’]+$", "", value.strip())
    normalized = re.sub(r"\[[^\]]{1,40}\]", " ", normalized)
    normalized = re.sub(r"\([^)]{1,40}\)", " ", normalized)
    return _normalize_space(normalized)


def _extract_query_terms(value: str) -> list[str]:
    tokens = []
    for token in re.findall(r"[0-9A-Za-z가-힣]+", value.lower()):
        if len(token) < 2 or token in GENERIC_QUERY_TOKENS:
            continue
        tokens.append(token)
    return tokens


def _dedupe_queries(queries: list[str]) -> list[str]:
    seen: set[str] = set()
    deduped: list[str] = []
    for query in queries:
        normalized = _normalize_space(query)
        if not normalized:
            continue
        key = normalized.lower()
        if key in seen:
            continue
        seen.add(key)
        deduped.append(normalized)
    return deduped


def _search_youtube_videos_with_fallbacks(
    queries: list[str],
    trace_id: str | None = None,
) -> list[CandidateVideo]:
    if not settings.youtube_api_key.strip():
        raise IssueRelatedVideoServiceError("YOUTUBE_API_KEY is not configured.")

    max_candidates = max(1, settings.youtube_related_video_max_candidates)
    collected: list[CandidateVideo] = []
    seen_video_ids: set[str] = set()
    search_windows = [
        settings.youtube_related_video_recent_days,
        settings.youtube_related_video_fallback_days,
        None,
    ]

    for days in search_windows:
        for query in queries:
            for candidate in _search_youtube_videos(
                query,
                published_after_days=days,
                trace_id=trace_id,
            ):
                if candidate.videoId in seen_video_ids:
                    continue
                seen_video_ids.add(candidate.videoId)
                collected.append(candidate)
                if len(collected) >= max_candidates:
                    return collected
        if collected:
            return collected

    return collected


def _search_youtube_videos(
    query: str,
    published_after_days: int | None,
    trace_id: str | None = None,
) -> list[CandidateVideo]:
    params: dict[str, str | int] = {
        "part": "snippet",
        "q": query,
        "type": "video",
        "maxResults": min(10, max(1, settings.youtube_related_video_max_candidates)),
        "order": "relevance",
        "safeSearch": "moderate",
        "key": settings.youtube_api_key,
    }
    if settings.youtube_related_video_embeddable_only:
        params["videoEmbeddable"] = "true"
    if published_after_days is not None and published_after_days > 0:
        params["publishedAfter"] = _youtube_datetime_days_ago(published_after_days)

    started_at = time.perf_counter()
    try:
        with httpx.Client(timeout=8.0, follow_redirects=True) as client:
            response = client.get(settings.youtube_search_url, params=params)
        response.raise_for_status()
        payload = response.json()
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise IssueRelatedVideoServiceError(
            f"YouTube HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.RequestError as exc:
        raise IssueRelatedVideoServiceError(
            f"YouTube request failed: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise IssueRelatedVideoServiceError("YouTube returned malformed JSON.") from exc

    candidates: list[CandidateVideo] = []
    for item in payload.get("items", []):
        candidate = _candidate_from_youtube_item(item, query=query)
        if candidate is not None and not _looks_like_short(candidate):
            candidates.append(candidate)

    logger.info(
        "[chatbot][issue-videos][%s] youtube_search_done elapsed_ms=%.1f query=%s days=%s candidates=%s",
        trace_id or "-",
        (time.perf_counter() - started_at) * 1000,
        query,
        published_after_days,
        len(candidates),
    )
    return candidates


def _candidate_from_youtube_item(
    item: object,
    query: str,
) -> CandidateVideo | None:
    if not isinstance(item, dict):
        return None
    raw_id = item.get("id")
    snippet = item.get("snippet")
    if not isinstance(raw_id, dict) or not isinstance(snippet, dict):
        return None

    video_id = raw_id.get("videoId")
    title = _strip_html(snippet.get("title"))
    if not isinstance(video_id, str) or not video_id.strip() or not title:
        return None

    description = _strip_html(snippet.get("description"))
    thumbnails = snippet.get("thumbnails")
    thumbnail_url = None
    if isinstance(thumbnails, dict):
        for key in ("high", "medium", "default"):
            thumbnail = thumbnails.get(key)
            if isinstance(thumbnail, dict) and isinstance(thumbnail.get("url"), str):
                thumbnail_url = thumbnail["url"]
                break

    return CandidateVideo(
        videoId=video_id.strip(),
        title=title,
        channelTitle=_strip_html(snippet.get("channelTitle")) or "YouTube",
        description=description,
        publishedAt=_strip_html(snippet.get("publishedAt")),
        thumbnailUrl=thumbnail_url,
        url=f"https://www.youtube.com/watch?v={video_id.strip()}",
        embedUrl=f"https://www.youtube.com/embed/{video_id.strip()}",
        query=query,
    )


def _looks_like_short(candidate: CandidateVideo) -> bool:
    haystack = f"{candidate.title} {candidate.description or ''}".lower()
    return "#shorts" in haystack or "#short" in haystack


def _request_video_filter(
    request_payload: IssueRelatedVideosRequest,
    candidates: list[CandidateVideo],
    trace_id: str | None = None,
) -> dict[str, object]:
    payload = {
        "model": settings.openai_video_filter_model,
        "reasoning_effort": settings.openai_video_filter_reasoning_effort,
        "max_completion_tokens": settings.openai_video_filter_max_completion_tokens,
        "response_format": {
            "type": "json_schema",
            "json_schema": _filter_response_schema(),
        },
        "messages": _build_filter_messages(request_payload, candidates),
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
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise IssueRelatedVideoServiceError(
            f"LLM HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.RequestError as exc:
        raise IssueRelatedVideoServiceError(
            f"LLM request failed: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise IssueRelatedVideoServiceError("LLM returned malformed JSON.") from exc

    usage = response_payload.get("usage")
    logger.info(
        "[chatbot][issue-videos][%s] llm_filter_done status=%s elapsed_ms=%.1f model=%s candidates=%s total_tokens=%s",
        trace_id or "-",
        response.status_code,
        (time.perf_counter() - started_at) * 1000,
        settings.openai_video_filter_model,
        len(candidates),
        usage.get("total_tokens") if isinstance(usage, dict) else "-",
    )
    return response_payload


def _build_filter_messages(
    request_payload: IssueRelatedVideosRequest,
    candidates: list[CandidateVideo],
) -> list[dict[str, str]]:
    system_prompt = """
You select YouTube videos that are directly related to a news issue title.

Rules:
- Use issueTitle as the primary signal.
- Consider issueSummary, issueBackground, the user's question, and source article titles only as supporting context.
- Select at most 10 videos.
- Return an empty array when titles are generic, entertainment-only, unrelated, or only weakly connected.
- Score 1.0 for very direct title matches, 0.7 for clearly related context matches, below 0.7 for weak matches.
- The reason must be Korean and under 80 characters.
- Output only JSON matching the schema.
""".strip()

    candidate_payload = [
        {
            "videoId": candidate.videoId,
            "title": candidate.title,
            "channelTitle": candidate.channelTitle,
            "description": _limit_text(candidate.description or "", 240),
            "publishedAt": candidate.publishedAt,
            "query": candidate.query,
        }
        for candidate in candidates
    ]
    user_prompt = json.dumps(
        {
            "issue": {
                "countryCode": request_payload.countryCode,
                "issueId": request_payload.issueId,
                "issueTitle": request_payload.issueTitle,
                "issueSummary": _limit_text(request_payload.issueSummary or "", 500),
                "issueBackground": _limit_text(
                    request_payload.issueBackground or "",
                    500,
                ),
                "question": request_payload.question,
                "sourceTitles": [
                    source.title
                    for source in request_payload.sources[:5]
                    if source.title
                ],
            },
            "candidates": candidate_payload,
        },
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _filter_response_schema() -> dict[str, object]:
    return {
        "name": "issue_related_video_filter",
        "strict": True,
        "schema": {
            "type": "object",
            "additionalProperties": False,
            "required": ["videos"],
            "properties": {
                "videos": {
                    "type": "array",
                    "maxItems": MAX_RETURNED_VIDEOS,
                    "items": {
                        "type": "object",
                        "additionalProperties": False,
                        "required": ["videoId", "relevanceScore", "reason"],
                        "properties": {
                            "videoId": {"type": "string"},
                            "relevanceScore": {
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


def _extract_message_content(response_payload: dict[str, object]) -> str:
    choices = response_payload.get("choices")
    if not isinstance(choices, list) or not choices:
        raise IssueRelatedVideoServiceError("LLM response does not contain choices.")

    first_choice = choices[0]
    if not isinstance(first_choice, dict):
        raise IssueRelatedVideoServiceError("LLM response choice is invalid.")

    message = first_choice.get("message")
    if not isinstance(message, dict):
        raise IssueRelatedVideoServiceError("LLM response message is invalid.")

    refusal = message.get("refusal")
    if isinstance(refusal, str) and refusal.strip():
        raise IssueRelatedVideoServiceError(f"LLM refusal: {refusal.strip()}")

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

    raise IssueRelatedVideoServiceError("LLM response content is empty.")


def _parse_filter_response(content: str) -> dict[str, object]:
    try:
        parsed = json.loads(_cleanup_json_text(content))
    except json.JSONDecodeError as exc:
        raise IssueRelatedVideoServiceError("Invalid LLM JSON response.") from exc

    if not isinstance(parsed, dict) or not isinstance(parsed.get("videos"), list):
        raise IssueRelatedVideoServiceError("Invalid LLM filter payload.")

    return parsed


def _select_filtered_videos(
    parsed_payload: dict[str, object],
    candidates: list[CandidateVideo],
) -> list[RelatedIssueVideo]:
    candidate_by_id = {candidate.videoId: candidate for candidate in candidates}
    selected: list[RelatedIssueVideo] = []
    for item in parsed_payload.get("videos", []):
        if not isinstance(item, dict):
            continue
        video_id = item.get("videoId")
        if not isinstance(video_id, str):
            continue
        candidate = candidate_by_id.get(video_id)
        if candidate is None:
            continue
        score = _clamp_score(item.get("relevanceScore"))
        if score < MIN_RELEVANCE_SCORE:
            continue
        selected.append(
            _to_related_video(
                candidate,
                relevance_score=score,
                reason=_limit_text(
                    str(item.get("reason") or "이슈 제목과 관련된 영상입니다."),
                    80,
                ),
            )
        )

    selected.sort(key=lambda video: video.relevanceScore, reverse=True)
    return selected[:MAX_RETURNED_VIDEOS]


def _select_keyword_fallback_videos(
    request_payload: IssueRelatedVideosRequest,
    candidates: list[CandidateVideo],
) -> list[RelatedIssueVideo]:
    scored_candidates = []
    for candidate in candidates:
        score = _keyword_match_score(request_payload.issueTitle, candidate)
        if score <= 0:
            continue
        scored_candidates.append((score, candidate))

    scored_candidates.sort(key=lambda item: item[0], reverse=True)
    return [
        _to_related_video(
            candidate,
            relevance_score=max(MIN_RELEVANCE_SCORE, min(0.95, score)),
            reason="이슈 제목의 핵심 키워드가 영상 제목과 겹칩니다.",
        )
        for score, candidate in scored_candidates[:MAX_RETURNED_VIDEOS]
    ]


def _keyword_match_score(issue_title: str, candidate: CandidateVideo) -> float:
    issue_tokens = set(_extract_query_terms(issue_title))
    if not issue_tokens:
        return 0.0

    candidate_text = f"{candidate.title} {candidate.description or ''}"
    candidate_tokens = set(_extract_query_terms(candidate_text))
    overlap = issue_tokens & candidate_tokens
    phrase_match = issue_title.lower() in candidate.title.lower()
    if not overlap and not phrase_match:
        return 0.0

    token_score = len(overlap) / max(1, len(issue_tokens))
    phrase_bonus = 0.25 if phrase_match else 0.0
    title_overlap_bonus = (
        0.15 if issue_tokens & set(_extract_query_terms(candidate.title)) else 0.0
    )
    return min(1.0, 0.55 + token_score * 0.3 + phrase_bonus + title_overlap_bonus)


def _to_related_video(
    candidate: CandidateVideo,
    relevance_score: float,
    reason: str,
) -> RelatedIssueVideo:
    return RelatedIssueVideo(
        videoId=candidate.videoId,
        title=candidate.title,
        channelTitle=candidate.channelTitle,
        description=candidate.description,
        publishedAt=candidate.publishedAt,
        thumbnailUrl=candidate.thumbnailUrl,
        url=candidate.url,
        embedUrl=candidate.embedUrl,
        relevanceScore=relevance_score,
        reason=reason,
    )


def _strip_html(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    normalized = unescape(re.sub(r"<[^>]+>", " ", value))
    return _normalize_space(normalized) or None


def _cleanup_json_text(content: str) -> str:
    normalized = content.strip()
    if normalized.startswith("```"):
        normalized = re.sub(r"^```(?:json)?", "", normalized.strip(), flags=re.I)
        normalized = re.sub(r"```$", "", normalized.strip())
    return normalized.strip()


def _youtube_datetime_days_ago(days: int) -> str:
    return (
        datetime.now(UTC)
        .replace(microsecond=0)
        - timedelta(days=days)
    ).isoformat().replace("+00:00", "Z")


def _normalize_space(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip()


def _limit_text(text: str, max_chars: int) -> str:
    if len(text) <= max_chars:
        return text
    return text[: max_chars - 3].rstrip() + "..."


def _clamp_score(value: object) -> float:
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return 0.0
    return max(0.0, min(1.0, parsed))
