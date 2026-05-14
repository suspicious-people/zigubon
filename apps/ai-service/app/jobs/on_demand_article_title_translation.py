from __future__ import annotations

import logging

from app.db.repos.article_repo import (
    TITLE_TRANSLATION_PROCESSING,
    find_article_title_translation_state,
    mark_article_title_translation_failures,
    update_article_translated_titles,
)
from app.summarization.translator import TitleTranslationItem, translate_titles_to_ko

logger = logging.getLogger("ai_service")


def run_on_demand_article_title_translation(article_id: str) -> None:
    state = find_article_title_translation_state(article_id)
    if state is None:
        logger.info(
            "[title-translation][on-demand] skipped article_id=%s reason=not_found",
            article_id,
        )
        return

    status = str(state.get("status") or "").upper()
    if status != TITLE_TRANSLATION_PROCESSING:
        logger.info(
            "[title-translation][on-demand] skipped article_id=%s reason=status_changed status=%s",
            article_id,
            status or "-",
        )
        return

    title = str(state.get("title") or "").strip()
    language = str(state.get("language") or "").strip()
    try:
        translations = translate_titles_to_ko(
            [TitleTranslationItem(index=0, title=title, language=language)]
        )
        translated_title = translations.get(0)
        if translated_title:
            updated = update_article_translated_titles({article_id: translated_title})
            logger.info(
                "[title-translation][on-demand] completed article_id=%s updated=%d",
                article_id,
                updated,
            )
            return

        failed = mark_article_title_translation_failures([article_id])
        logger.info(
            "[title-translation][on-demand] failed article_id=%s failed=%d",
            article_id,
            failed,
        )
        return
    except Exception as exc:
        try:
            failed = mark_article_title_translation_failures(
                [article_id],
                detail=f"On-demand title translation failed: {exc.__class__.__name__}",
            )
        except Exception:
            logger.exception(
                "[title-translation][on-demand] failure_marking_failed article_id=%s",
                article_id,
            )
            return
        logger.exception(
            "[title-translation][on-demand] failed_by_exception article_id=%s failed=%d",
            article_id,
            failed,
        )
