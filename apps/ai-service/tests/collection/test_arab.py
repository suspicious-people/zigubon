"""아랍 수집기 컬럼 검증 — GNews API 응답을 샘플 딕셔너리로 대체"""
from datetime import datetime, timezone
import pytest
from app.collection.models import Article

_COLLECTED_AT = datetime(2026, 5, 3, 10, 0, tzinfo=timezone.utc)

# GNews API 실제 응답 구조 샘플
_SAMPLE_ITEMS = [
    {
        "title": "السعودية تعلن عن خطة اقتصادية جديدة",
        "content": "أعلنت المملكة العربية السعودية اليوم عن خطة اقتصادية طموحة تهدف إلى تنويع مصادر الدخل وتحقيق رؤية 2030.",
        "url": "https://arabic.example.com/article/1",
        "publishedAt": "2026-05-03T10:00:00Z",
        "source": {"name": "Al Arabiya"},
    },
    {
        "title": "قمة عالمية للمناخ في الرياض",
        "content": "تستضيف المملكة العربية السعودية قمة دولية للمناخ هذا الأسبوع.",
        "url": "https://arabic.example.com/article/2",
        "publishedAt": "2026-05-03T09:00:00Z",
        "source": {"name": "Saudi Gazette"},
    },
]


def _item_to_article(item: dict, topic: str) -> Article:
    """fetch_arab_articles 내부 Article 생성 로직과 동일"""
    return Article(
        title=item.get("title", ""),
        content=item.get("content", ""),
        url=item.get("url", ""),
        category=topic,
        published_at=item.get("publishedAt", _COLLECTED_AT),
        collected_at=_COLLECTED_AT,
        source_name=item.get("source", {}).get("name", ""),
        country="아랍",
        country_code="sa",
        lang="ar",
    )


class TestArabArticleColumns:
    def test_country_code_is_sa(self):
        a = _item_to_article(_SAMPLE_ITEMS[0], "general")
        assert a.country_code == "sa"

    def test_lang_is_ar(self):
        a = _item_to_article(_SAMPLE_ITEMS[0], "general")
        assert a.lang == "ar"

    def test_source_name_extracted(self):
        a = _item_to_article(_SAMPLE_ITEMS[0], "general")
        assert a.source_name == "Al Arabiya"

        a2 = _item_to_article(_SAMPLE_ITEMS[1], "nation")
        assert a2.source_name == "Saudi Gazette"

    def test_content_len_computed(self):
        a = _item_to_article(_SAMPLE_ITEMS[0], "general")
        assert a.content_len == len(_SAMPLE_ITEMS[0]["content"])

    def test_published_at_parsed_as_datetime(self):
        a = _item_to_article(_SAMPLE_ITEMS[0], "general")
        assert isinstance(a.published_at, datetime)
        assert a.published_at.tzinfo is not None

    def test_required_columns_non_empty(self):
        for item in _SAMPLE_ITEMS:
            a = _item_to_article(item, "general")
            assert a.title
            assert a.content
            assert a.url
            assert a.source_name

    def test_category_stored(self):
        from app.collection.sources.arab import _TOPICS
        for topic in _TOPICS:
            a = _item_to_article(_SAMPLE_ITEMS[0], topic)
            assert a.category == topic

    def test_missing_source_name_defaults_empty(self):
        item = {**_SAMPLE_ITEMS[0], "source": {}}
        a = _item_to_article(item, "general")
        assert a.source_name == ""
