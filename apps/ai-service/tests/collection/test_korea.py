import pytest
from datetime import datetime, timezone, timedelta
from app.collection.sources.korea import parse_korea_date, extract_korea_source
from app.collection.models import Article

class TestKoreaFullLogic:
    """한국 수집기 종합 유닛 테스트"""

    def test_parse_korea_date_conversion(self):
        fallback = datetime(2026, 5, 4, tzinfo=timezone.utc)
        # 1. KST 14:00 -> UTC 05:00 (9시간 차이)
        result = parse_korea_date("2026-05-04 14:00:00", fallback)
        assert result.hour == 5
        assert result.tzinfo == timezone.utc
        # 2. 에러 케이스
        assert parse_korea_date("", fallback) == fallback

    def test_extract_korea_source_cases(self):
        class MockEl:
            def __init__(self, alt=None, text=None):
                self.alt = alt
                self.text = text
            def has_attr(self, name): return self.alt is not None
            def __getitem__(self, key): return self.alt
            def get_text(self, strip=True): return self.text

        # 1. 로고 alt가 있을 때 (최우선)
        logo = MockEl(alt="조선일보")
        assert extract_korea_source(logo, None) == "조선일보"

        # 2. 로고는 없고 텍스트만 있을 때
        press = MockEl(text="중앙일보")
        assert extract_korea_source(None, press) == "중앙일보"

        # 3. 둘 다 없을 때 기본값
        assert extract_korea_source(None, None) == "네이버뉴스"

    def test_korea_article_model_validation(self):
        now = datetime.now(timezone.utc)
        a = Article(
            title="네이버 테스트 뉴스",
            content="안녕하세요 테스트 본문입니다. " * 30,
            url="https://n.news.naver.com/123",
            category="경제",
            published_at=now,
            collected_at=now,
            source_name="연합뉴스",
            country="한국",
            country_code="kr",
            lang="ko"
        )
        assert a.country == "한국"
        assert a.country_code == "kr"
        assert a.content_len > 300