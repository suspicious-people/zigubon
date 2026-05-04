"""미국 수집기 컬럼 검증 — NYT API 응답을 샘플 딕셔너리로 대체"""
from datetime import datetime, timezone
import pytest
from app.collection.models import Article

_COLLECTED_AT = datetime(2026, 5, 3, 10, 0, tzinfo=timezone.utc)

# NYT Article Search API 실제 응답 구조 샘플
_SAMPLE_DOCS = [
    {
        "headline": {"main": "Trump Announces New Tariff Plan"},
        "abstract": "President Trump unveiled a sweeping new tariff proposal targeting imports from Asia.",
        "lead_paragraph": "In a Rose Garden ceremony on Monday, President Trump announced a new round of tariffs.",
        "web_url": "https://www.nytimes.com/2026/05/03/politics/trump-tariff.html",
        "pub_date": "2026-05-03T10:00:00+0000",
    },
    {
        "headline": {"main": "Fed Holds Interest Rates Steady"},
        "abstract": "The Federal Reserve left its benchmark interest rate unchanged on Wednesday.",
        "lead_paragraph": "Federal Reserve officials voted to keep their key interest rate at its current level.",
        "web_url": "https://www.nytimes.com/2026/05/03/business/fed-rates.html",
        "pub_date": "2026-05-03T14:00:00+0000",
    },
    {
        "headline": {"main": "No Abstract Article"},
        "abstract": "",
        "lead_paragraph": "This article has only a lead paragraph, no abstract.",
        "web_url": "https://www.nytimes.com/2026/05/03/national/no-abstract.html",
        "pub_date": "2026-05-03T12:00:00+0000",
    },
]


def _doc_to_article(d: dict, desk: str) -> Article:
    """fetch_usa_articles 내부 Article 생성 로직과 동일"""
    content = d.get("abstract", "") or d.get("lead_paragraph", "")
    return Article(
        title=d.get("headline", {}).get("main", "No Title"),
        content=content,
        url=d.get("web_url", ""),
        category=desk,
        published_at=d.get("pub_date", _COLLECTED_AT),
        collected_at=_COLLECTED_AT,
        source_name="New York Times",
        country="미국",
        country_code="us",
        lang="en",
    )


class TestUsaArticleColumns:
    def test_country_code_is_us(self):
        a = _doc_to_article(_SAMPLE_DOCS[0], "Politics")
        assert a.country_code == "us"

    def test_lang_is_en(self):
        a = _doc_to_article(_SAMPLE_DOCS[0], "Politics")
        assert a.lang == "en"

    def test_source_name_is_nyt(self):
        a = _doc_to_article(_SAMPLE_DOCS[0], "Politics")
        assert a.source_name == "New York Times"

    def test_title_extracted(self):
        a = _doc_to_article(_SAMPLE_DOCS[0], "Politics")
        assert a.title == "Trump Announces New Tariff Plan"

    def test_content_len_computed(self):
        a = _doc_to_article(_SAMPLE_DOCS[0], "Politics")
        assert a.content_len > 0

    def test_abstract_fallback_to_lead_paragraph(self):
        """abstract가 비어있으면 lead_paragraph를 content로 사용"""
        a = _doc_to_article(_SAMPLE_DOCS[2], "National")
        assert "lead paragraph" in a.content.lower()

    def test_pub_date_plus0000_parsed_as_datetime(self):
        """+0000 형식 pub_date가 datetime으로 파싱되는지 확인
        실패 시: usa.py에서 pub_date.replace('+0000', '+00:00') 변환 필요 (S6-10)
        """
        a = _doc_to_article(_SAMPLE_DOCS[0], "Politics")
        assert isinstance(a.published_at, datetime)
        assert a.published_at.tzinfo is not None

    def test_category_stored(self):
        for desk in ("Politics", "Business", "Technology", "Science", "Health", "National"):
            a = _doc_to_article(_SAMPLE_DOCS[0], desk)
            assert a.category == desk

    def test_required_columns_non_empty(self):
        for doc in _SAMPLE_DOCS:
            a = _doc_to_article(doc, "Politics")
            assert a.title
            assert a.url
