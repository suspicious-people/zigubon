from __future__ import annotations

import logging
import hashlib
from dataclasses import dataclass

from pydantic import ValidationError

from app.core.config import settings
from app.db.repos.summary_repo import (
    find_current_issue_summary_source_articles,
    find_display_issue_summary_candidates,
    find_issue_keywords,
    find_issue_summary_article_ids,
    find_issue_summary_state,
    mark_issue_summary_failed,
    replace_issue_summary_articles,
    upsert_issue_summary,
)
from app.summarization.summarizer import (
    NEWS_SUMMARY_PROMPT_VERSION,
    NewsSummaryRequest,
    NewsSummaryServiceError,
    summarize_news_issue,
)

logger = logging.getLogger("ai_service")


@dataclass(frozen=True)
class IssueSummaryPipelineReport:
    total: int
    generated: int
    skipped: int
    failed: int


def generate_pipeline_summaries(pipeline_run_id: int) -> IssueSummaryPipelineReport:
    if not settings.news_summary_generation_enabled:
        logger.info(
            "[pipeline-summary] skipped pipeline_run_id=%s reason=disabled",
            pipeline_run_id,
        )
        return IssueSummaryPipelineReport(total=0, generated=0, skipped=0, failed=0)

    candidates = find_display_issue_summary_candidates(
        pipeline_run_id,
        settings.news_summary_root_limit_per_country,
    )
    generated = 0
    skipped = 0
    failed = 0

    logger.info(
        "[pipeline-summary] started pipeline_run_id=%s candidates=%s",
        pipeline_run_id,
        len(candidates),
    )

    for candidate in candidates:
        issue_id = str(candidate["id"])
        trace_id = f"pipeline-summary:{pipeline_run_id}:{issue_id}"

        try:
            source_articles = find_current_issue_summary_source_articles(issue_id)
            source_article_ids = [article["id"] for article in source_articles]

            if not source_articles:
                mark_issue_summary_failed(issue_id)
                failed += 1
                logger.warning(
                    "[pipeline-summary] failed issue_id=%s reason=source_articles_not_found",
                    issue_id,
                )
                continue

            if _is_reusable_summary(issue_id, source_article_ids):
                skipped += 1
                logger.info(
                    "[pipeline-summary] skipped issue_id=%s reason=ready_source_and_prompt_unchanged",
                    issue_id,
                )
                continue

            payload = NewsSummaryRequest(
                issue_id=issue_id,
                issue_type=candidate["issue_type"],
                title=candidate["title"],
                keywords=find_issue_keywords(issue_id),
                country_code=candidate["country_code"],
                country_name=candidate["country_name"],
                article_count=candidate["article_count"],
                hot_score=candidate["hot_score"],
                articles=source_articles,
            )
            response = summarize_news_issue(payload, trace_id=trace_id)
            used_article_ids = _filter_used_article_ids(
                response.used_article_ids,
                source_article_ids,
            )

            if not used_article_ids:
                mark_issue_summary_failed(issue_id)
                failed += 1
                logger.warning(
                    "[pipeline-summary] failed issue_id=%s reason=relevant_source_articles_not_found",
                    issue_id,
                )
                continue

            upsert_issue_summary(
                issue_id,
                response.summary_ko,
                response.background_ko,
                response.prompt_version,
                response.model,
                _source_article_ids_hash(source_article_ids),
            )
            replace_issue_summary_articles(issue_id, used_article_ids)

            generated += 1
            logger.info(
                "[pipeline-summary] generated issue_id=%s articles=%s warnings=%s",
                issue_id,
                len(used_article_ids),
                ",".join(response.warnings) or "-",
            )
        except (NewsSummaryServiceError, ValidationError) as exception:
            mark_issue_summary_failed(issue_id)
            failed += 1
            logger.warning(
                "[pipeline-summary] failed issue_id=%s error=%s",
                issue_id,
                str(exception),
            )
        except Exception:
            mark_issue_summary_failed(issue_id)
            failed += 1
            logger.exception(
                "[pipeline-summary] unexpected_failed issue_id=%s",
                issue_id,
            )

    logger.info(
        "[pipeline-summary] completed pipeline_run_id=%s total=%s generated=%s skipped=%s failed=%s",
        pipeline_run_id,
        len(candidates),
        generated,
        skipped,
        failed,
    )
    return IssueSummaryPipelineReport(
        total=len(candidates),
        generated=generated,
        skipped=skipped,
        failed=failed,
    )


def _is_reusable_summary(issue_id: str, source_article_ids: list[str]) -> bool:
    state = find_issue_summary_state(issue_id)
    if (
        state is None
        or state["status"] != "READY"
        or not state["has_summary"]
        or not state["has_background"]
        or state["prompt_version"] != NEWS_SUMMARY_PROMPT_VERSION
    ):
        return False

    source_article_ids_hash = state.get("source_article_ids_hash")
    if source_article_ids_hash:
        return source_article_ids_hash == _source_article_ids_hash(source_article_ids)

    previous_article_ids = find_issue_summary_article_ids(issue_id)
    return previous_article_ids == source_article_ids


def _filter_used_article_ids(
    used_article_ids: list[str],
    source_article_ids: list[str],
) -> list[str]:
    source_article_id_set = set(source_article_ids)
    filtered_article_ids: list[str] = []
    seen: set[str] = set()
    for article_id in used_article_ids or []:
        normalized_id = str(article_id).strip()
        if normalized_id not in source_article_id_set or normalized_id in seen:
            continue
        seen.add(normalized_id)
        filtered_article_ids.append(normalized_id)
    return filtered_article_ids


def _source_article_ids_hash(article_ids: list[str]) -> str:
    normalized = "\n".join(str(article_id) for article_id in article_ids)
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()
