import asyncio
import logging
import sys
from playwright.async_api import async_playwright
from app.collection.sources.korea import fetch_korea_articles

logger = logging.getLogger("ai_service")

async def _run_korea_check():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page()
        
        logger.info("🇰🇷 [한국 네이버 데이터 모델 검증] 시작...")
        # 섹션별 1개씩 수집
        results = await fetch_korea_articles(page, target_count=1)
        await browser.close()
        return results

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, stream=sys.stdout, format="%(asctime)s [%(levelname)s] %(message)s")
    
    results = asyncio.run(_run_korea_check())

    if results:
        for i, a in enumerate(results):
            article_dict = a.model_dump()
            print("\n" + "🇰🇷" * 45)
            print(f"🔥 [검증 {i + 1}] {article_dict['category']} 섹션 전체 데이터")
            print("🇰🇷" * 45)
            print(f"▶ 제목: {article_dict['title']}")
            print(f"▶ 언론사: {article_dict['source_name']}")
            print(f"▶ 발행일: {article_dict['published_at']} (UTC)")
            print(f"▶ 국가/언어: {article_dict['country']}({article_dict['country_code']}) / {article_dict['lang']}")
            print("-" * 20 + " [ 본문 전문 ] " + "-" * 20)
            print(article_dict['content'])
            print("-" * 60)
            print(f"▶ 글자수: {article_dict['content_len']}자")
            print("=" * 90)
    else:
        print("❌ 수집된 데이터가 없습니다.")