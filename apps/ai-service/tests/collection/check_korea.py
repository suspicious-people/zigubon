"""
한국 수집기 실제 크롤링 샘플 출력 스크립트

실행: VS Code ▶ 버튼 또는
      /c/Users/SSAFY/miniforge3/python.exe tests/collection/check_korea.py

Playwright로 네이버 뉴스 정치 섹션에서 실제로 2건을 크롤링해서 전체 컬럼을 출력한다.
※ 실제 브라우저를 띄우므로 2~3분 소요됩니다.
"""
import asyncio
import sys
import os

_AI_SERVICE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, _AI_SERVICE_DIR)
from dotenv import load_dotenv
load_dotenv(os.path.join(_AI_SERVICE_DIR, ".env"))

from datetime import datetime, timezone
from playwright.async_api import async_playwright

from app.collection.sources.korea import fetch_korea_articles

SAMPLE_COUNT = 2
SEP = "─" * 65


def _print_article(i, a):
    pub_eq_col = a.published_at == a.collected_at
    print(f"\n[{i}] {a.category} | {a.title}")
    print(SEP)
    print(f"  url          : {a.url}")
    print(f"  source_name  : {a.source_name}")
    print(f"  published_at : {a.published_at}{' ⚠️  collected_at과 동일! (S6-9 미완료)' if pub_eq_col else ' ✅'}")
    print(f"  collected_at : {a.collected_at}")
    print(f"  country_code : {a.country_code}  /  lang: {a.lang}")
    print(f"  content_len  : {a.content_len}{' ⚠️  0!' if a.content_len == 0 else ' ✅'}")
    print(f"\n  [본문 전체]")
    print(f"  {a.content}")


async def main():
    print(f"\n🇰🇷 한국 수집기 실제 크롤링 샘플 (정치 섹션 {SAMPLE_COUNT}건)")
    print("  Playwright로 실제 크롤링하므로 2~3분 소요됩니다...\n")

    async with async_playwright() as p:
        browser = await p.chromium.launch(
            headless=True,
            args=["--disable-blink-features=AutomationControlled"],
        )
        context = await browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
        )
        page = await context.new_page()
        await page.add_init_script("Object.defineProperty(navigator, 'webdriver', {get: () => undefined})")

        print("  네이버 뉴스 크롤링 중 (정치 섹션만)...")
        articles = await fetch_korea_articles(page, target_count=SAMPLE_COUNT)

        await browser.close()

    print(f"\n{'=' * 65}")
    print(f"  결과 ({len(articles)}건)")
    print(f"{'=' * 65}")
    for i, a in enumerate(articles, 1):
        _print_article(i, a)

    print(f"\n완료 — ⚠️ 항목이 있으면 파싱 로직 확인 필요")


if __name__ == "__main__":
    asyncio.run(main())
