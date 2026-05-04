"""한국 수집기 컬럼 검증 — BeautifulSoup 파싱 로직을 샘플 HTML로 테스트 (Playwright 없음)"""
from datetime import datetime, timezone
import pytest
from bs4 import BeautifulSoup

from app.collection.models import Article

_COLLECTED_AT = datetime(2026, 5, 3, 10, 0, tzinfo=timezone.utc)

# 네이버 뉴스 상세 페이지 HTML 샘플
_SAMPLE_HTML = """
<html><body>
  <div id="title_area">
    <span>트럼프 관세 협상 진전 가능성 시사</span>
  </div>
  <div id="newsct_article">
    <p>정부는 오늘 트럼프 대통령과의 협상에서 관세 완화 가능성을 시사했다.</p>
    <p>외교부 관계자는 "양측 간 진전이 있었다"고 밝혔다.</p>
    <div class="byline">기자 홍길동 hong@naver.com</div>
    <div class="article_footer">무단 전재 및 재배포 금지</div>
  </div>
</body></html>
"""

_MISSING_TITLE_HTML = """
<html><body>
  <div id="newsct_article"><p>본문만 있고 제목 없음</p></div>
</body></html>
"""

_MISSING_BODY_HTML = """
<html><body>
  <div id="title_area"><span>제목만 있음</span></div>
</body></html>
"""


def _parse_korea_article(html: str, url: str, category: str) -> Article | None:
    """korea.py 내 Article 생성 로직을 그대로 추출 (Playwright 의존성 제거)"""
    soup = BeautifulSoup(html, "html.parser")
    title_el = soup.select_one("#title_area span") or soup.select_one(".media_end_head_headline")
    body_el = soup.select_one("#newsct_article")
    if not title_el or not body_el:
        return None
    for junk in body_el.select(".byline, .article_footer, .img_desc, script, style"):
        junk.decompose()
    return Article(
        title=title_el.get_text(strip=True),
        content=body_el.get_text(separator=" ", strip=True),
        url=url,
        category=category,
        published_at=_COLLECTED_AT,
        collected_at=_COLLECTED_AT,
        source_name="네이버뉴스",
        country="한국",
        country_code="kr",
        lang="ko",
    )


class TestKoreaArticleColumns:
    def test_title_extracted(self):
        a = _parse_korea_article(_SAMPLE_HTML, "https://n.news.naver.com/article/1", "정치")
        assert a is not None
        assert a.title == "트럼프 관세 협상 진전 가능성 시사"

    def test_country_code_is_kr(self):
        a = _parse_korea_article(_SAMPLE_HTML, "https://n.news.naver.com/article/1", "정치")
        assert a.country_code == "kr"

    def test_lang_is_ko(self):
        a = _parse_korea_article(_SAMPLE_HTML, "https://n.news.naver.com/article/1", "정치")
        assert a.lang == "ko"

    def test_content_len_computed(self):
        a = _parse_korea_article(_SAMPLE_HTML, "https://n.news.naver.com/article/1", "정치")
        assert a.content_len > 0

    def test_byline_removed_from_content(self):
        a = _parse_korea_article(_SAMPLE_HTML, "https://n.news.naver.com/article/1", "정치")
        assert "홍길동" not in a.content

    def test_article_footer_removed_from_content(self):
        a = _parse_korea_article(_SAMPLE_HTML, "https://n.news.naver.com/article/1", "정치")
        assert "무단 전재" not in a.content

    def test_actual_content_preserved(self):
        a = _parse_korea_article(_SAMPLE_HTML, "https://n.news.naver.com/article/1", "정치")
        assert "관세 완화" in a.content

    def test_category_stored(self):
        for cat in ("정치", "경제", "사회", "생활/문화", "IT/과학"):
            a = _parse_korea_article(_SAMPLE_HTML, "https://n.news.naver.com/article/1", cat)
            assert a.category == cat

    def test_missing_title_returns_none(self):
        result = _parse_korea_article(_MISSING_TITLE_HTML, "https://n.news.naver.com/article/2", "사회")
        assert result is None

    def test_missing_body_returns_none(self):
        result = _parse_korea_article(_MISSING_BODY_HTML, "https://n.news.naver.com/article/3", "사회")
        assert result is None
