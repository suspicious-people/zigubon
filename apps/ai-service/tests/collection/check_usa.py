import asyncio
import logging
import sys
from playwright.async_api import async_playwright
from app.collection.sources.usa import fetch_usa_articles

logger = logging.getLogger("ai_service")

async def _run_usa_visual_check():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
        )
        page = await context.new_page()

        logger.info("🇺🇸 [미국 CNN 데이터 모델 검증] 시작...")
        # 각 섹션별 샘플 수집
        results = await fetch_usa_articles(page, target_count=6)
        await browser.close()
        return results

if __name__ == "__main__":
    # 로깅 설정
    logging.basicConfig(level=logging.INFO, stream=sys.stdout, format="%(asctime)s [%(levelname)s] %(message)s")
    
    # 체크 실행
    results = asyncio.run(_run_usa_visual_check())

    if results:
        for i, a in enumerate(results):
            # 모델을 딕셔너리로 변환하여 모든 필드 출력
            article_dict = a.model_dump()

            print("\n" + "🇺🇸" * 45)
            print(f"🔥 [검증 {i + 1}] {article_dict['category']} 섹션 데이터 모델 전체 값")
            print("🇺🇸" * 45)

            # 1. 메타데이터 영역
            print(f"▶ 제목(title): {article_dict['title']}")
            print(f"▶ URL(url): {article_dict['url']}")
            print(f"▶ 언론사(source_name): {article_dict['source_name']}")
            print(f"▶ 카테고리(category): {article_dict['category']}")
            print(f"▶ 발행일(published_at): {article_dict['published_at']} (UTC)")
            print(f"▶ 수집일(collected_at): {article_dict['collected_at']} (UTC)")

            # 2. 국가 정보
            print(f"▶ 국가(country): {article_dict['country']}")
            print(f"▶ 국가코드(country_code): {article_dict['country_code']}")
            print(f"▶ 언어(lang): {article_dict['lang']}")

            # 3. 본문 영역 (전체 출력)
            print("-" * 20 + " [ 본문 전문 (Full Text) ] " + "-" * 20)
            print(article_dict['content'])
            print("-" * 60)

            # 4. 자동 계산 및 전처리 필드
            print(f"▶ 본문 글자수(content_len): {article_dict['content_len']}자")
            print(f"▶ 전처리 텍스트(clean_text): '{article_dict['clean_text']}' (전처리 단계 대기 중)")
            print("=" * 90)
    else:
        print("❌ 수집된 데이터가 없습니다. 섹션 URL이나 실시간 뉴스 여부를 확인하세요.")