from __future__ import annotations

import logging

from app.db.repos.article_repo import (
    find_articles_missing_translated_titles,
    update_article_translated_titles,
)
from app.summarization.translator import TitleTranslationItem, translate_titles_to_ko

logger = logging.getLogger("ai_service")


def backfill_article_title_translations(limit: int = 500) -> int:
    articles = find_articles_missing_translated_titles(limit)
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
    logger.info(
        "[title-backfill] completed targets=%d translated=%d updated=%d",
        len(articles),
        len(article_translations),
        updated,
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
