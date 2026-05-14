from __future__ import annotations

import json
from datetime import datetime
from dataclasses import replace

from app.collection.models import Article
from app.db.repos import article_repo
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


def test_translate_titles_to_ko_calls_api_once_for_40_item_batch(monkeypatch):
    monkeypatch.setattr(
        translator,
        "settings",
        replace(
            translator.settings,
            llm_provider="openai",
            gms_key="test-key",
            openai_title_translation_batch_size=40,
        ),
    )
    calls: list[list[int]] = []

    def fake_post_title_translation_payload(
        payload: dict[str, object],
    ) -> dict[str, object]:
        items = json.loads(payload["messages"][1]["content"])["items"]
        indexes = [item["index"] for item in items]
        calls.append(indexes)
        return {
            "choices": [
                {
                    "message": {
                        "content": json.dumps(
                            {
                                "translations": [
                                    {
                                        "index": index,
                                        "title_ko": f"번역된 제목 {index}",
                                    }
                                    for index in indexes
                                ]
                            },
                            ensure_ascii=False,
                        )
                    }
                }
            ]
        }

    monkeypatch.setattr(
        translator,
        "_post_title_translation_payload",
        fake_post_title_translation_payload,
    )

    result = translate_titles_to_ko(
        [
            TitleTranslationItem(index, f"Oil price headline {index}", "en")
            for index in range(40)
        ]
    )

    assert calls == [list(range(40))]
    assert len(result) == 40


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


def test_parse_title_translation_content_rejects_source_script_leftovers():
    content = json.dumps(
        {
            "translations": [
                {
                    "index": 1,
                    "title_ko": "알아흘리 충격 소식: با مواجهة التعاون",
                },
                {
                    "index": 2,
                    "title_ko": "다기능 마우스, サンワサプライ 출시",
                },
                {
                    "index": 3,
                    "title_ko": "브리지스톤, 차세대 타이어 실증 실험 공개",
                },
            ]
        },
        ensure_ascii=False,
    )

    result = translator._parse_title_translation_content(
        content,
        [
            TitleTranslationItem(1, "الأهلي يتلقى صدمة", "ar"),
            TitleTranslationItem(2, "サンワサプライが発売", "ja"),
            TitleTranslationItem(3, "ブリヂストン、次世代タイヤ実験公開", "ja"),
        ],
    )

    assert result == {
        3: "브리지스톤, 차세대 타이어 실증 실험 공개",
    }


def test_parse_title_translation_content_expands_common_hanja_abbreviations():
    content = json.dumps(
        {
            "translations": [
                {
                    "index": 1,
                    "title_ko": "美 대선 이후 中 반도체 정책 변화",
                },
                {
                    "index": 2,
                    "title_ko": "日 증시 강세와 北 미사일 변수",
                },
            ]
        },
        ensure_ascii=False,
    )

    result = translator._parse_title_translation_content(content)

    assert result == {
        1: "미국 대선 이후 중국 반도체 정책 변화",
        2: "일본 증시 강세와 북한 미사일 변수",
    }


def test_parse_title_translation_content_rejects_dense_cjk_leftovers():
    content = json.dumps(
        {
            "translations": [
                {
                    "index": 1,
                    "title_ko": "스바루 電動自転車 시스템 확대",
                },
                {
                    "index": 2,
                    "title_ko": "한국 車 업계 수출 확대",
                },
            ]
        },
        ensure_ascii=False,
    )

    result = translator._parse_title_translation_content(content)

    assert result == {
        2: "한국 車 업계 수출 확대",
    }


def test_title_translation_batch_uses_single_structured_payload(monkeypatch):
    calls: list[dict[str, object]] = []

    def fake_post_title_translation_payload(
        payload: dict[str, object],
    ) -> dict[str, object]:
        calls.append(payload)
        return {
            "choices": [
                {
                    "message": {
                        "content": json.dumps(
                            {
                                "translations": [
                                    {
                                        "index": 1,
                                        "title_ko": "국제 유가 상승",
                                    }
                                ]
                            },
                            ensure_ascii=False,
                        )
                    }
                }
            ]
        }

    monkeypatch.setattr(
        translator,
        "_post_title_translation_payload",
        fake_post_title_translation_payload,
    )

    result = translator._request_title_translation_batch(
        [TitleTranslationItem(1, "Oil prices rise", "en")]
    )

    assert result == {1: "국제 유가 상승"}
    assert len(calls) == 1
    assert calls[0]["response_format"] == {
        "type": "json_schema",
        "json_schema": translator._title_translation_response_schema(),
    }
    assert "reasoning_effort" in calls[0]


def test_translate_titles_to_ko_does_not_retry_invalid_json(monkeypatch):
    monkeypatch.setattr(
        translator,
        "settings",
        replace(translator.settings, llm_provider="openai", gms_key="test-key"),
    )
    calls = 0

    def fake_post_title_translation_payload(
        payload: dict[str, object],
    ) -> dict[str, object]:
        nonlocal calls
        calls += 1
        return {
            "choices": [
                {
                    "message": {
                        "content": "{not json",
                    }
                }
            ]
        }

    monkeypatch.setattr(
        translator,
        "_post_title_translation_payload",
        fake_post_title_translation_payload,
    )

    result = translate_titles_to_ko(
        [
            TitleTranslationItem(1, "Oil prices rise", "en"),
            TitleTranslationItem(2, "Stocks fall", "en"),
        ]
    )

    assert result == {}
    assert calls == 1


def test_translate_titles_to_ko_does_not_retry_empty_content(monkeypatch):
    monkeypatch.setattr(
        translator,
        "settings",
        replace(translator.settings, llm_provider="openai", gms_key="test-key"),
    )
    calls = 0

    def fake_post_title_translation_payload(
        payload: dict[str, object],
    ) -> dict[str, object]:
        nonlocal calls
        calls += 1
        return {
            "choices": [
                {
                    "message": {
                        "content": "",
                    }
                }
            ]
        }

    monkeypatch.setattr(
        translator,
        "_post_title_translation_payload",
        fake_post_title_translation_payload,
    )

    result = translate_titles_to_ko(
        [
            TitleTranslationItem(1, "Oil prices rise", "en"),
            TitleTranslationItem(2, "Stocks fall", "en"),
        ]
    )

    assert result == {}
    assert calls == 1


def test_translate_titles_to_ko_keeps_partial_batch_without_item_retry(monkeypatch):
    monkeypatch.setattr(
        translator,
        "settings",
        replace(translator.settings, llm_provider="openai", gms_key="test-key"),
    )
    calls: list[list[int]] = []

    def fake_post_title_translation_payload(
        payload: dict[str, object],
    ) -> dict[str, object]:
        items = json.loads(payload["messages"][1]["content"])["items"]
        indexes = [item["index"] for item in items]
        calls.append(indexes)
        translations = [
            {
                "index": 1,
                "title_ko": "혼다 전동 어시스트 자전거 시스템 확대",
            },
            {
                "index": 2,
                "title_ko": "알아흘리 충격 소식: با مواجهة التعاون",
            },
        ]
        return {
            "choices": [
                {
                    "message": {
                        "content": json.dumps(
                            {"translations": translations},
                            ensure_ascii=False,
                        )
                    }
                }
            ]
        }

    monkeypatch.setattr(
        translator,
        "_post_title_translation_payload",
        fake_post_title_translation_payload,
    )

    result = translate_titles_to_ko(
        [
            TitleTranslationItem(1, "ホンダが開発した電動アシスト自転車", "ja"),
            TitleTranslationItem(2, "الأهلي يتلقى صدمة قبل مواجهة التعاون", "ar"),
        ]
    )

    assert result == {
        1: "혼다 전동 어시스트 자전거 시스템 확대",
    }
    assert calls == [[1, 2]]


def test_translate_article_titles_blocks_inline_translation_during_ingestion(monkeypatch):
    monkeypatch.setattr(
        article_repo,
        "settings",
        replace(article_repo.settings, article_title_translation_inline_enabled=True),
    )

    article = _article(title="Oil prices rise", language="en")

    result = article_repo._translate_article_titles([article])
    metadata = article_repo._title_translation_metadata(article, None)

    assert result == {}
    assert metadata == (
        article_repo.TITLE_TRANSLATION_PENDING,
        None,
        None,
        None,
    )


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
    captured_failures: list[str] = []

    def fake_mark_failures(article_ids: list[str]) -> int:
        captured_failures.extend(article_ids)
        return len(article_ids)

    monkeypatch.setattr(
        title_backfill,
        "mark_article_title_translation_failures",
        fake_mark_failures,
    )

    updated = title_backfill.backfill_article_title_translations(limit=20)

    assert updated == 2
    assert captured_updates == {
        "article-ja": "포피 플레이타임 의류 2탄 출시",
        "article-ar": "국제 유가 상승",
    }
    assert captured_failures == []


def test_backfill_article_title_translations_logs_metrics(monkeypatch):
    monkeypatch.setattr(
        title_backfill,
        "settings",
        replace(
            title_backfill.settings,
            llm_provider="openai",
            gms_key="test-key",
            openai_title_translation_batch_size=2,
            article_title_translation_max_items_per_run=10,
        ),
    )
    monkeypatch.setattr(
        title_backfill,
        "find_articles_missing_translated_titles",
        lambda limit: [
            {"id": "article-1", "title": "Oil prices rise", "language": "en"},
            {"id": "article-2", "title": "Stocks climb", "language": "en"},
            {"id": "article-3", "title": "円安進行", "language": "ja"},
        ],
    )
    monkeypatch.setattr(
        title_backfill,
        "translate_titles_to_ko",
        lambda items: {
            0: "국제 유가 상승",
            2: "엔화 약세 진행",
        },
    )
    monkeypatch.setattr(
        title_backfill,
        "update_article_translated_titles",
        lambda translations: len(translations),
    )
    monkeypatch.setattr(
        title_backfill,
        "mark_article_title_translation_failures",
        lambda article_ids: len(article_ids),
    )

    logged_messages: list[str] = []

    def fake_log_info(message: str, *args: object) -> None:
        logged_messages.append(message % args)

    monkeypatch.setattr(title_backfill.logger, "info", fake_log_info)

    updated = title_backfill.backfill_article_title_translations(limit=10)

    assert updated == 2
    metrics_log = "\n".join(logged_messages)
    assert "selected_count=3" in metrics_log
    assert "api_call_count=2" in metrics_log
    assert "completed_count=2" in metrics_log
    assert "failed_count=1" in metrics_log
    assert "skipped_count=0" in metrics_log


def test_backfill_article_title_translations_caps_requested_limit(monkeypatch):
    monkeypatch.setattr(
        title_backfill,
        "settings",
        replace(title_backfill.settings, article_title_translation_max_items_per_run=10),
    )
    captured_limits: list[int] = []

    def fake_find_articles_missing_translated_titles(limit: int):
        captured_limits.append(limit)
        return []

    monkeypatch.setattr(
        title_backfill,
        "find_articles_missing_translated_titles",
        fake_find_articles_missing_translated_titles,
    )

    updated = title_backfill.backfill_article_title_translations(limit=50)

    assert updated == 0
    assert captured_limits == [10]


def test_backfill_article_title_translations_marks_untranslated_rows_failed(monkeypatch):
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
        },
    )
    monkeypatch.setattr(
        title_backfill,
        "update_article_translated_titles",
        lambda translations: len(translations),
    )
    captured_failures: list[str] = []

    def fake_mark_failures(article_ids: list[str]) -> int:
        captured_failures.extend(article_ids)
        return len(article_ids)

    monkeypatch.setattr(
        title_backfill,
        "mark_article_title_translation_failures",
        fake_mark_failures,
    )

    updated = title_backfill.backfill_article_title_translations(limit=20)

    assert updated == 1
    assert captured_failures == ["article-ar"]


def _article(title: str, language: str) -> Article:
    now = datetime(2026, 5, 14, 12, 0, 0)
    return Article(
        title=title,
        content=f"{title} content",
        url=f"https://example.com/{language}/{abs(hash(title))}",
        category="경제",
        published_at=now,
        collected_at=now,
        source_name="GNews",
        country="United States",
        country_code="USA",
        lang=language,
    )
