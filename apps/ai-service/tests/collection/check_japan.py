"""
일본 수집기 실제 크롤링 샘플 출력 스크립트

실행: VS Code ▶ 버튼 또는
      /c/Users/SSAFY/miniforge3/python.exe tests/collection/check_japan.py

Playwright로 야후재팬 국내 카테고리에서 실제로 2건을 크롤링해서 전체 컬럼을 출력한다.
※ 실제 브라우저를 띄우므로 2~3분 소요됩니다.
"""
import asyncio
import sys
import os

# .env 로드 (CWD 무관하게 ai-service/.env를 찾음)
_AI_SERVICE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, _AI_SERVICE_DIR)
from dotenv import load_dotenv
load_dotenv(os.path.join(_AI_SERVICE_DIR, ".env"))

from datetime import datetime, timezone
from playwright.async_api import async_playwright

from app.collection.sources.japan import _fetch_urls, _get_article, _parse_date
from app.collection.models import Article

SAMPLE_COUNT = 2  # 크롤링할 기사 수
SEP = "─" * 65


def _print_article(i: int, a: Article):
    pub_eq_col = a.published_at == a.collected_at
    print(f"\n[{i}] {a.category} | {a.title}")
    print(SEP)
    print(f"  url          : {a.url}")
    print(f"  source_name  : {a.source_name or '(없음) ⚠️'}")
    print(f"  published_at : {a.published_at}{' ⚠️  collected_at과 동일!' if pub_eq_col else ' ✅'}")
    print(f"  collected_at : {a.collected_at}")
    print(f"  country_code : {a.country_code}  /  lang: {a.lang}")
    print(f"  content_len  : {a.content_len}{' ⚠️  0!' if a.content_len == 0 else ' ✅'}")
    print(f"\n  [본문 전체]")
    print(f"  {a.content}")


async def main():
    collected_at = datetime.now(timezone.utc)
    print(f"\n🇯🇵 일본 수집기 실제 크롤링 샘플 (국내 카테고리 {SAMPLE_COUNT}건)")
    print("  Playwright로 실제 크롤링하므로 2~3분 소요됩니다...\n")

    async with async_playwright() as p:
        browser = await p.chromium.launch(
            headless=True,
            args=["--disable-blink-features=AutomationControlled"],
        )
        category_page = await browser.new_page()
        article_page  = await browser.new_page()

        print("  카테고리 페이지에서 URL 수집 중...")
        url_rows = await _fetch_urls(
            category_page,
            "https://news.yahoo.co.jp/categories/domestic",
            "국내",
            max_pages=1,
        )
        url_rows = url_rows[:SAMPLE_COUNT]
        print(f"  {len(url_rows)}건 URL 확보 → 본문 크롤링 시작\n")

        articles = []
        for row in url_rows:
            print(f"  크롤링 중: {row['url'][:60]}...")
            content, pub_str = await _get_article(article_page, row["url"])
            published_at = _parse_date(pub_str or row["published_at"], fallback=collected_at)
            articles.append(Article(
                title=row["title"],
                content=content,
                url=row["url"],
                category=row["category"],
                published_at=published_at,
                collected_at=collected_at,
                source_name=row["source_name"],
                country="일본",
                country_code="jp",
                lang="ja",
            ))

        await browser.close()

    print(f"\n{'=' * 65}")
    print(f"  결과 ({len(articles)}건)")
    print(f"{'=' * 65}")
    for i, a in enumerate(articles, 1):
        _print_article(i, a)

    print(f"\n완료 — ⚠️ 항목이 있으면 파싱 로직 확인 필요")


if __name__ == "__main__":
    asyncio.run(main())
