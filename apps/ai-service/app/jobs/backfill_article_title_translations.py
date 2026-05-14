from __future__ import annotations

import logging

from app.core.config import settings
from app.db.repos.article_repo import (
    find_articles_missing_translated_titles,
    mark_article_title_translation_failures,
    update_article_translated_titles,
)
from app.summarization.translator import TitleTranslationItem, translate_titles_to_ko

logger = logging.getLogger("ai_service")


def backfill_article_title_translations(limit: int = 500) -> int:
    effective_limit = min(
        max(0, limit),
        max(1, settings.article_title_translation_max_items_per_run),
    )
    if effective_limit == 0:
        logger.info("[title-backfill] skipped reason=no_budget limit=%d", limit)
        return 0

    articles = find_articles_missing_translated_titles(effective_limit)
    if not articles:
        logger.info("[title-backfill] skipped reason=no_target_articles")
        return 0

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
    logger.info(
        "[title-backfill] completed targets=%d translated=%d updated=%d failed=%d",
        len(articles),
        len(article_translations),
        updated,
        failed,
    )
    return updated


if __name__ == "__main__":
    import sys

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(message)s",
        stream=sys.stdout,
    )
    backfill_article_title_translations()
