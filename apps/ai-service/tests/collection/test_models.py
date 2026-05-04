"""Article 모델 공통 검증 — 실제 수집 없이 모델 동작만 테스트"""
from datetime import datetime, timezone
import pytest
from app.collection.models import Article

_NOW = datetime(2026, 5, 3, 10, 0, tzinfo=timezone.utc)

def _make_article(**kwargs) -> Article:
    defaults = dict(
        title="제목", content="본문 내용입니다.",
        url="https://example.com/1", category="정치",
        published_at=_NOW, collected_at=_NOW,
        source_name="테스트언론사", country="한국",
        country_code="kr", lang="ko",
    )
    return Article(**{**defaults, **kwargs})


def test_content_len_auto_computed():
    content = "본문 내용입니다."
    a = _make_article(content=content)
    assert a.content_len == len(content)


def test_content_len_not_overwritten_when_provided():
    a = _make_article(content="abc", content_len=999)
    assert a.content_len == 999


def test_clean_text_default_empty():
    a = _make_article()
    assert a.clean_text == ""


def test_country_code_stored():
    for code in ("jp", "sa", "kr", "us"):
        a = _make_article(country_code=code)
        assert a.country_code == code


def test_lang_stored():
    for lang in ("ja", "ar", "ko", "en"):
        a = _make_article(lang=lang)
        assert a.lang == lang


def test_published_at_is_datetime():
    a = _make_article(published_at=_NOW)
    assert isinstance(a.published_at, datetime)
    assert a.published_at.tzinfo is not None
