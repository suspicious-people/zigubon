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


def test_title_translation_batch_retries_with_more_compatible_payload(monkeypatch):
    calls: list[dict[str, object]] = []

    def fake_post_title_translation_payload(
        payload: dict[str, object],
    ) -> dict[str, object]:
        calls.append(payload)
        if len(calls) < 3:
            raise RuntimeError("unsupported option")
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
    assert calls[0]["response_format"] == {
        "type": "json_schema",
        "json_schema": translator._title_translation_response_schema(),
    }
    assert "reasoning_effort" in calls[0]
    assert calls[1]["response_format"] == {
        "type": "json_schema",
        "json_schema": translator._title_translation_response_schema(),
    }
    assert "reasoning_effort" not in calls[1]
    assert calls[2]["response_format"] == {"type": "json_object"}
    assert "reasoning_effort" not in calls[2]


def test_translate_titles_to_ko_retries_invalid_batch_items(monkeypatch):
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
        if indexes == [1, 2]:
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
        elif indexes == [1]:
            translations = [
                {
                    "index": 1,
                    "title_ko": "혼다 전동 어시스트 자전거 시스템 확대",
                }
            ]
        else:
            translations = [
                {
                    "index": 2,
                    "title_ko": "알아흘리, 알타아원전 앞두고 충격 소식",
                }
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
        2: "알아흘리, 알타아원전 앞두고 충격 소식",
    }
    assert [1, 2] in calls
    assert [2] in calls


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
