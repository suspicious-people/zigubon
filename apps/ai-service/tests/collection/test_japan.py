"""일본 수집기 파싱 함수 단위 테스트 — Playwright 없이 실행 가능"""
from datetime import datetime, timezone
import pytest
from bs4 import BeautifulSoup

from app.collection.sources.japan import _parse_date, _get_published_at, _clean_content
from app.collection.models import Article

_FALLBACK = datetime(2026, 1, 1, tzinfo=timezone.utc)


# ── _parse_date ───────────────────────────────────────────────
class TestParseDate:
    def test_iso_format(self):
        result = _parse_date("2026-05-03T08:10:00+00:00", _FALLBACK)
        assert result == datetime(2026, 5, 3, 8, 10, tzinfo=timezone.utc)

    def test_yahoo_card_format(self):
        # "5/3(日) 8:10" JST → UTC 변환: 5/2 23:10 UTC
        result = _parse_date("5/3(日) 8:10", _FALLBACK)
        assert result.month == 5
        assert result.day == 2
        assert result.hour == 23
        assert result.minute == 10

    def test_literal_datetime_string_returns_fallback(self):
        # Yahoo Japan이 datetime="datetime" 리터럴을 넣는 케이스
        result = _parse_date("datetime", _FALLBACK)
        assert result == _FALLBACK

    def test_empty_string_returns_fallback(self):
        result = _parse_date("", _FALLBACK)
        assert result == _FALLBACK

    def test_garbage_string_returns_fallback(self):
        result = _parse_date("not-a-date", _FALLBACK)
        assert result == _FALLBACK


# ── _get_published_at ─────────────────────────────────────────
class TestGetPublishedAt:
    def test_meta_published_time(self):
        html = '<meta property="article:published_time" content="2026-05-03T08:10:00+00:00">'
        result = _get_published_at(BeautifulSoup(html, "html.parser"))
        assert "2026-05-03" in result

    def test_time_datetime_valid_iso(self):
        html = '<time datetime="2026-05-03T08:10:00+00:00">5/3(日) 8:10</time>'
        result = _get_published_at(BeautifulSoup(html, "html.parser"))
        assert result == "2026-05-03T08:10:00+00:00"

    def test_time_datetime_literal_ignored(self):
        # datetime="datetime" 리터럴 → 텍스트에서 파싱해야 함
        html = '<time datetime="datetime">5/3(日) 8:10</time>'
        result = _get_published_at(BeautifulSoup(html, "html.parser"))
        assert result != "datetime"
        assert result != ""

    def test_no_date_returns_empty(self):
        html = "<p>날짜 없는 페이지</p>"
        result = _get_published_at(BeautifulSoup(html, "html.parser"))
        assert result == ""


# ── _clean_content ────────────────────────────────────────────
class TestCleanContent:
    def test_removes_pagination(self):
        # 실제 Yahoo Japan 패턴: 前へ[공백/숫자]+次へ 숫자/숫자ページ
        text = "본문 내용입니다. 前へ 次へ 1 / 3ページ 더 많은 내용"
        result = _clean_content(text)
        assert "ページ" not in result

    def test_removes_related_articles_section(self):
        text = "기사 본문\n【関連記事】\n관련 기사 제목 1\n관련 기사 제목 2"
        result = _clean_content(text)
        assert "関連記事" not in result

    def test_removes_video_section(self):
        text = "기사 본문\n【動画】영상 설명"
        result = _clean_content(text)
        assert "動画" not in result

    def test_empty_input(self):
        assert _clean_content("") == ""

    def test_normal_text_unchanged(self):
        text = "岩手県山林火災。大槌町が鎮圧宣言を行った。"
        result = _clean_content(text)
        assert "岩手県" in result


# ── Article 모델 (일본) ───────────────────────────────────────
class TestJapanArticle:
    def _make(self, **kwargs) -> Article:
        now = datetime(2026, 5, 3, 8, 10, tzinfo=timezone.utc)
        defaults = dict(
            title="岩手県山林火災", content="本文テキストです。本文テキストです。",
            url="https://news.yahoo.co.jp/articles/abc123", category="국내",
            published_at=now, collected_at=now,
            source_name="共同通信", country="일본",
            country_code="jp", lang="ja",
        )
        return Article(**{**defaults, **kwargs})

    def test_required_columns(self):
        a = self._make()
        assert a.title
        assert a.content
        assert a.url
        assert a.source_name
        assert a.category

    def test_content_len_computed(self):
        content = "本文テキストです。"
        a = self._make(content=content)
        assert a.content_len == len(content)

    def test_published_at_not_equal_collected_at(self):
        collected = datetime(2026, 5, 3, 10, 0, tzinfo=timezone.utc)
        published = datetime(2026, 5, 3, 8, 10, tzinfo=timezone.utc)
        a = self._make(published_at=published, collected_at=collected)
        assert a.published_at != a.collected_at
