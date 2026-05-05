"""
일본 수집기 실제 크롤링 샘플 출력 스크립트

실행: VS Code ▶ 버튼 또는
      /c/Users/SSAFY/miniforge3/python.exe tests/collection/check_japan.py

Playwright로 야후재팬 전 카테고리(8개)에서 각 5건씩 크롤링해서 전체 컬럼을 출력한다.
※ 실제 브라우저를 띄우므로 시간이 소요됩니다.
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

from app.collection.sources.japan import _fetch_urls, _get_article, _parse_date, YAHOO_CATEGORY_URLS
from app.collection.models import Article

SAMPLE_COUNT = 5  # 카테고리별 크롤링할 기사 수


def _print_article(i: int, a: Article):
    article_dict = a.model_dump()

    print(f"🔥 [검증 {i}] {article_dict['category']} 섹션 데이터 모델 전체 값")

    print(f"▶ 제목(title): {article_dict['title']}")
    print(f"▶ URL(url): {article_dict['url']}")
    print(f"▶ 언론사(source_name): {article_dict['source_name']}")
    print(f"▶ 카테고리(category): {article_dict['category']}")
    print(f"▶ 발행일(published_at): {article_dict['published_at']}")
    print(f"▶ 수집일(collected_at): {article_dict['collected_at']}")

    print(f"▶ 국가(country): {article_dict['country']}")
    print(f"▶ 국가코드(country_code): {article_dict['country_code']}")
    print(f"▶ 언어(lang): {article_dict['lang']}")

    print("-" * 20 + " [ 본문 전문 (Full Text) ] " + "-" * 20)
    print(article_dict['content'])
    print("-" * 60)

    print(f"▶ 본문 글자수(content_len): {article_dict['content_len']}자")
    print(f"▶ 전처리 텍스트(clean_text): '{article_dict['clean_text']}' (현재 빈값, 전처리 단계에서 채워짐)")
    print("=" * 90)


async def main():
    collected_at = datetime.now(timezone.utc)
    print(f"\n🇯🇵 일본 수집기 전 카테고리 샘플 ({len(YAHOO_CATEGORY_URLS)}개 카테고리 × {SAMPLE_COUNT}건)")
    print("  Playwright로 실제 크롤링하므로 시간이 소요됩니다...\n")

    async with async_playwright() as p:
        browser = await p.chromium.launch(
            headless=True,
            args=["--disable-blink-features=AutomationControlled"],
        )
        category_page = await browser.new_page()
        article_page  = await browser.new_page()

        for category, url in YAHOO_CATEGORY_URLS:
            print(f"\n{'=' * 90}")
            print(f"  📂 카테고리: {category}  ({url})")
            print(f"{'=' * 90}")

            url_rows = await _fetch_urls(category_page, url, category, max_pages=1)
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

            print()
            if articles:
                for i, a in enumerate(articles, 1):
                    _print_article(i, a)
            else:
                print("❌ 수집된 데이터가 없습니다.")

        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
