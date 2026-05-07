"""
4개국 수집기를 순차 await로 호출해서 하나의 Article 리스트로 합친다.
순차 실행 이유: Playwright 인스턴스를 동시에 여러 개 띄우면 메모리 폭증.
각 소스가 실패해도 나머지는 계속 실행한다.
asyncio.run() 사용 금지 — FastAPI event loop와 충돌.
"""
import logging
from playwright.async_api import async_playwright
from app.collection.models import Article
from app.collection.sources.japan import fetch_japan_articles
from app.collection.sources.arab import fetch_arab_articles
from app.collection.sources.korea import fetch_korea_articles
from app.collection.sources.usa import fetch_usa_articles

logger = logging.getLogger("ai_service")


async def collect_articles() -> list[Article]:
    async def _safe(coro, name: str) -> list[Article]:
        try:
            result = await coro
            logger.info("[collect] %s %d건", name, len(result))
            return result
        except Exception as e:
            logger.error("[collect] %s 실패: %s", name, e)
            return []

    # 변수 초기화 (에러 발생 시 빈 리스트로 합치기 위해)
    japan, arab, korea, usa = [], [], [], []

    # 1. 사우디아라비아 아랍어 수집 (API 방식이라 브라우저 불필요)
    arab = await _safe(fetch_arab_articles(), "사우디아라비아")

    # 2. 브라우저가 필요한 국가들 (일본, 한국) — 브라우저 1개 공유
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(
                headless=True,
                args=["--disable-blink-features=AutomationControlled"],
            )
            # 한국용 스텔스 컨텍스트 (네이버 봇 감지 우회)
            context = await browser.new_context(
                user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
            )
            korea_page = await context.new_page()
            await korea_page.add_init_script("Object.defineProperty(navigator, 'webdriver', {get: () => undefined})")

            # 일본 수집 — browser 전달 (내부에서 탭 2개 생성)
            japan = await _safe(fetch_japan_articles(browser), "일본")

            # 한국 수집 — 스텔스 설정된 page 전달
            korea = await _safe(fetch_korea_articles(korea_page, target_count=60), "한국")

            # 미국 수집 — CNN 크롤러, 별도 page 사용
            usa_page = await context.new_page()
            usa = await _safe(fetch_usa_articles(usa_page, target_count=300), "미국")

            await browser.close()
    except Exception as e:
        logger.error(f"[collect] 브라우저 실행 단계 실패: {e}")

    all_articles = japan + arab + korea + usa
    logger.info("[collect] 전체 %d건", len(all_articles))
    return all_articles
