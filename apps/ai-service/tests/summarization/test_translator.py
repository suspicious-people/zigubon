from __future__ import annotations

import json
from dataclasses import replace

from app.summarization import translator
from app.summarization.translator import (
    TitleTranslationItem,
    translate_titles_to_ko,
)
from app.jobs import backfill_article_title_translations as title_backfill


def test_translate_titles_to_ko_requests_only_non_korean_titles(monkeypatch):
    monkeypatch.setattr(
        translator,
        "settings",
        replace(translator.settings, llm_provider="openai", gms_key="test-key"),
    )
    requested_batches: list[list[TitleTranslationItem]] = []

    def fake_request_title_translation_batch(
        items: list[TitleTranslationItem],
    ) -> dict[int, str]:
        requested_batches.append(items)
        return {
            item.index: f"번역된 제목 {item.index}"
            for item in items
        }

    monkeypatch.setattr(
        translator,
        "_request_title_translation_batch",
        fake_request_title_translation_batch,
    )

    result = translate_titles_to_ko(
        [
            TitleTranslationItem(0, "한국어 제목", "ko"),
            TitleTranslationItem(1, "『Poppy Playtime』アパレル第2弾が登場", "ja"),
            TitleTranslationItem(2, "Oil prices rise as demand grows", "en"),
            TitleTranslationItem(3, "أسعار النفط ترتفع", "ar"),
        ]
    )

    assert [[item.index for item in batch] for batch in requested_batches] == [
        [1, 2, 3]
    ]
    assert result == {
        1: "번역된 제목 1",
        2: "번역된 제목 2",
        3: "번역된 제목 3",
    }


def test_translate_titles_to_ko_skips_when_llm_unavailable(monkeypatch):
    monkeypatch.setattr(
        translator,
        "settings",
        replace(translator.settings, llm_provider="stub", gms_key=""),
    )

    result = translate_titles_to_ko(
        [TitleTranslationItem(1, "Oil prices rise as demand grows", "en")]
    )

    assert result == {}


def test_parse_title_translation_content_accepts_code_fence():
    content = "```json\n%s\n```" % json.dumps(
        {
            "translations": [
                {"index": 1, "title_ko": "포피 플레이타임 의류 2탄 출시"},
                {"index": 2, "title_ko": "국제 유가 상승"},
                {"index": 3, "title_ko": "Oil prices rise"},
            ]
        },
        ensure_ascii=False,
    )

    result = translator._parse_title_translation_content(content)

    assert result == {
        1: "포피 플레이타임 의류 2탄 출시",
        2: "국제 유가 상승",
    }


def test_backfill_article_title_translations_updates_existing_rows(monkeypatch):
    monkeypatch.setattr(
        title_backfill,
        "find_articles_missing_translated_titles",
        lambda limit: [
            {
                "id": "article-ja",
                "title": "『Poppy Playtime』アパレル第2弾が登場",
                "language": "ja",
            },
            {
                "id": "article-ar",
                "title": "أسعار النفط ترتفع",
                "language": "ar",
            },
        ],
    )
    monkeypatch.setattr(
        title_backfill,
        "translate_titles_to_ko",
        lambda items: {
            0: "포피 플레이타임 의류 2탄 출시",
            1: "국제 유가 상승",
        },
    )
    captured_updates: dict[str, str] = {}

    def fake_update(translations: dict[str, str]) -> int:
        captured_updates.update(translations)
        return len(translations)

    monkeypatch.setattr(
        title_backfill,
        "update_article_translated_titles",
        fake_update,
    )

    updated = title_backfill.backfill_article_title_translations(limit=20)

    assert updated == 2
    assert captured_updates == {
        "article-ja": "포피 플레이타임 의류 2탄 출시",
        "article-ar": "국제 유가 상승",
    }
