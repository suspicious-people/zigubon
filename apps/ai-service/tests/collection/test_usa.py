import pytest
from datetime import datetime, timezone
from app.collection.sources.usa import parse_usa_date, extract_usa_source
from app.collection.models import Article

class TestUsaFullLogic:
    """미국 수집기 종합 유닛 테스트"""

    def test_parse_usa_date_various_cases(self):
        fallback = datetime(2026, 5, 4, tzinfo=timezone.utc)
        # 1. 정상 ISO 포맷 (Z 포함)
        assert parse_usa_date("2026-05-03T23:31:42Z", fallback).hour == 23
        # 2. 잘못된 형식 (fallback 작동)
        assert parse_usa_date("wrong-date-string", fallback) == fallback
        # 3. 빈 값 (fallback 작동)
        assert parse_usa_date(None, fallback) == fallback

    def test_extract_usa_source_mapping(self):
        # 1. Reuters 판별 (대소문자 무관)
        assert extract_usa_source("CNN", "By Reuters") == "Reuters"
        # 2. Associated Press 판별
        assert extract_usa_source("CNN", "By Associated Press") == "Associated Press (AP)"
        assert extract_usa_source("CNN", "By AP") == "Associated Press (AP)"
        # 3. 메타 정보가 있고 바이라인이 일반인일 때
        assert extract_usa_source("CNN", "By Jeonghee Han") == "CNN"
        # 4. 모든 정보가 없을 때 기본값
        assert extract_usa_source(None, "") == "CNN"

    def test_usa_article_model_validation(self):
        now = datetime.now(timezone.utc)
        # 본문 길이에 따른 content_len 자동 계산 검증
        content = "This is a test content. " * 20
        a = Article(
            title="CNN Test News",
            content=content,
            url="https://cnn.com/test",
            category="Tech",
            published_at=now,
            collected_at=now,
            source_name="CNN",
            country="미국",
            country_code="us",
            lang="en"
        )
        assert a.content_len == len(content)
        assert a.country_code == "us"
        assert a.lang == "en"