from __future__ import annotations

import logging
import math
import time

from app.core.config import settings
from app.db.repos.article_repo import (
    find_articles_missing_translated_titles,
    mark_article_title_translation_failures,
    update_article_translated_titles,
)
from app.summarization.translator import TitleTranslationItem, translate_titles_to_ko

logger = logging.getLogger("ai_service")


def backfill_article_title_translations(limit: int = 500) -> int:
    started_at = time.perf_counter()
    effective_limit = min(
        max(0, limit),
        max(1, settings.article_title_translation_max_items_per_run),
    )
    if effective_limit == 0:
        _log_backfill_metrics(
            reason="no_budget",
            selected_count=0,
            api_call_count=0,
            completed_count=0,
            failed_count=0,
            skipped_count=0,
            started_at=started_at,
        )
        return 0

    articles = find_articles_missing_translated_titles(effective_limit)
    if not articles:
        _log_backfill_metrics(
            reason="no_target_articles",
            selected_count=0,
            api_call_count=0,
            completed_count=0,
            failed_count=0,
            skipped_count=0,
            started_at=started_at,
        )
        return 0

    api_call_count = _estimate_title_translation_api_call_count(len(articles))
    translations = translate_titles_to_ko(
        [
            TitleTranslationItem(
                index=index,
                title=str(article["title"]),
                language=str(article.get("language") or ""),
            )
            for index, article in enumerate(articles)
        ]
    )

    article_translations = {
        str(articles[index]["id"]): translated_title
        for index, translated_title in translations.items()
        if index < len(articles)
    }
    updated = update_article_translated_titles(article_translations)
    failed_article_ids = [
        str(article["id"])
        for index, article in enumerate(articles)
        if index not in translations
    ]
    failed = mark_article_title_translation_failures(failed_article_ids)
    completed_count = len(article_translations)
    skipped_count = max(0, len(articles) - completed_count - failed)
    _log_backfill_metrics(
        reason="completed",
        selected_count=len(articles),
        api_call_count=api_call_count,
        completed_count=completed_count,
        failed_count=failed,
        skipped_count=skipped_count,
        started_at=started_at,
    )
    return updated


def _estimate_title_translation_api_call_count(selected_count: int) -> int:
    if selected_count <= 0:
        return 0
    if settings.llm_provider.lower() == "stub" or not settings.gms_key.strip():
        return 0
    batch_size = max(1, settings.openai_title_translation_batch_size)
    return math.ceil(selected_count / batch_size)


def _log_backfill_metrics(
    *,
    reason: str,
    selected_count: int,
    api_call_count: int,
    completed_count: int,
    failed_count: int,
    skipped_count: int,
    started_at: float,
) -> None:
    logger.info(
        "[title-backfill] metrics reason=%s selected_count=%d api_call_count=%d completed_count=%d failed_count=%d skipped_count=%d elapsed_ms=%.1f",
        reason,
        selected_count,
        api_call_count,
        completed_count,
        failed_count,
        skipped_count,
        (time.perf_counter() - started_at) * 1000,
    )


if __name__ == "__main__":
    import sys

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(message)s",
        stream=sys.stdout,
    )
    backfill_article_title_translations()
