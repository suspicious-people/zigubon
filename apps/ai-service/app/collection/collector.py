"""
4개국 수집기를 asyncio.gather로 병렬 실행해서 하나의 Article 리스트로 합친다.
- Arab: API 방식 (브라우저 불필요) → 브라우저 그룹과 동시 실행
- Japan/Korea/USA: 단일 브라우저 인스턴스 내 별도 페이지로 동시 실행
  (인스턴스 여러 개 = 메모리 폭증. 페이지 분리 = 안전)
각 소스가 실패해도 나머지는 계속 실행한다.
asyncio.run() 사용 금지 — FastAPI event loop와 충돌.
"""
import asyncio
import logging
import time

from playwright.async_api import async_playwright

from app.collection.models import Article
from app.collection.sources.arab import fetch_arab_articles
from app.collection.sources.japan import fetch_japan_articles
from app.collection.sources.korea import fetch_korea_articles
from app.collection.sources.usa import fetch_usa_articles

logger = logging.getLogger("ai_service")


def _fmt(seconds: float) -> str:
    m, s = divmod(int(seconds), 60)
    return f"{m}분 {s}초" if m else f"{s}초"


async def collect_articles() -> list[Article]:
    async def _safe(coro, name: str) -> list[Article]:
        t0 = time.perf_counter()
        try:
            result = await coro
            elapsed = time.perf_counter() - t0
            logger.info("[collect] %s %d건 (소요: %s)", name, len(result), _fmt(elapsed))
            return result
        except Exception as e:
            elapsed = time.perf_counter() - t0
            logger.error("[collect] %s 실패 (소요: %s): %s", name, _fmt(elapsed), e)
            return []

    total_start = time.perf_counter()
    arab, japan, korea, usa = [], [], [], []

    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(
                headless=True,
                args=["--disable-blink-features=AutomationControlled"],
            )

            # 한국+미국 공용 스텔스 컨텍스트 (네이버 봇 감지 우회)
            # add_init_script를 context 레벨로 적용 → 이 context에서 생성되는 모든 페이지에 자동 적용
            context = await browser.new_context(
                user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
            )
            await context.add_init_script("Object.defineProperty(navigator, 'webdriver', {get: () => undefined})")

            # 4개국 병렬 수집
            # Japan: browser 전달 (내부에서 카테고리별 전용 페이지 생성)
            # Korea/USA: context 전달 (내부에서 섹션별 전용 페이지 생성)
            # Arab: API 방식이라 브라우저와 무관하게 동시 실행
            arab, japan, korea, usa = await asyncio.gather(
                _safe(fetch_arab_articles(), "사우디아라비아"),
                _safe(fetch_japan_articles(browser), "일본"),
                _safe(fetch_korea_articles(context, target_count=60), "한국"),
                _safe(fetch_usa_articles(context, target_count=300), "미국"),
            )

            await browser.close()
    except Exception as e:
        logger.error(f"[collect] 브라우저 실행 단계 실패: {e}")

    all_articles = japan + arab + korea + usa
    total_elapsed = time.perf_counter() - total_start
    logger.info("[collect] 전체 %d건 | 총 소요: %s", len(all_articles), _fmt(total_elapsed))
    return all_articles
