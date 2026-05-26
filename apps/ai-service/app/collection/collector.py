"""
12개국 수집기를 asyncio.gather로 병렬 실행해서 하나의 Article 리스트로 합친다.
- GNews API 기반 국가(Arab/신규 8개국): 브라우저 불필요 → 모두 동시 실행
- Japan/Korea/USA: 단일 브라우저 인스턴스 내 별도 페이지로 동시 실행
  (인스턴스 여러 개 = 메모리 폭증. 페이지 분리 = 안전)
각 소스가 실패해도 나머지는 계속 실행한다.
asyncio.run() 사용 금지 — FastAPI event loop와 충돌.
"""
import asyncio
import logging
import os
import time

from playwright.async_api import async_playwright

from app.collection.models import Article
from app.core.config import settings
from app.collection.sources.arab import fetch_arab_articles
from app.collection.sources.japan import fetch_japan_articles
from app.collection.sources.korea import fetch_korea_articles
from app.collection.sources.usa import fetch_usa_articles
from app.collection.sources.china import fetch_china_articles
from app.collection.sources.india import fetch_india_articles
from app.collection.sources.brazil import fetch_brazil_articles
from app.collection.sources.australia import fetch_australia_articles
from app.collection.sources.russia import fetch_russia_articles
from app.collection.sources.uk import fetch_uk_articles
from app.collection.sources.norway import fetch_norway_articles
from app.collection.sources.egypt import fetch_egypt_articles
from app.collection.sources.iran import fetch_iran_articles

logger = logging.getLogger("ai_service")


def _positive_int_env(name: str, default: int) -> int:
    raw = os.getenv(name)
    if not raw:
        return default
    try:
        return max(1, int(raw))
    except ValueError:
        logger.warning("[%s] 정수 값이 아니라 기본값 %d을 사용합니다: %s", name, default, raw)
        return default


BLOCKED_RESOURCE_TYPES = {"image", "media", "font", "stylesheet"}
PLAYWRIGHT_COUNTRY_CONCURRENCY = _positive_int_env("COLLECTION_PLAYWRIGHT_COUNTRY_CONCURRENCY", 1)
STEALTH_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)


def _fmt(seconds: float) -> str:
    m, s = divmod(int(seconds), 60)
    return f"{m}분 {s}초" if m else f"{s}초"


async def collect_articles() -> list[Article]:
    async def _block_heavy_resources(route, request) -> None:
        if request.resource_type in BLOCKED_RESOURCE_TYPES:
            await route.abort()
            return
        await route.continue_()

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
    all_articles: list[Article] = []

    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(
                headless=True,
                args=["--disable-blink-features=AutomationControlled"],
            )

            # 텍스트 수집용 공용 스텔스 컨텍스트 (네이버 봇 감지 우회)
            # add_init_script를 context 레벨로 적용 → 이 context에서 생성되는 모든 페이지에 자동 적용
            context = await browser.new_context(
                user_agent=STEALTH_USER_AGENT
            )
            await context.add_init_script("Object.defineProperty(navigator, 'webdriver', {get: () => undefined})")
            await context.route("**/*", _block_heavy_resources)

            playwright_semaphore = asyncio.Semaphore(PLAYWRIGHT_COUNTRY_CONCURRENCY)

            async def _safe_playwright(coro_factory, name: str) -> list[Article]:
                async with playwright_semaphore:
                    return await _safe(coro_factory(), name)

            # COLLECT_COUNTRY_<ISO2>=false 인 국가는 건너뜀
            tasks = []
            if settings.collect_country_sa:
                tasks.append(_safe(fetch_arab_articles(), "사우디아라비아"))
            if settings.collect_country_jp:
                tasks.append(_safe_playwright(lambda: fetch_japan_articles(context), "일본"))
            if settings.collect_country_kr:
                tasks.append(_safe_playwright(lambda: fetch_korea_articles(context, target_count=60), "한국"))
            if settings.collect_country_us:
                tasks.append(_safe_playwright(lambda: fetch_usa_articles(context, target_count=300), "미국"))
            if settings.collect_country_cn:
                tasks.append(_safe(fetch_china_articles(), "중국"))
            if settings.collect_country_in:
                tasks.append(_safe(fetch_india_articles(), "인도"))
            if settings.collect_country_br:
                tasks.append(_safe(fetch_brazil_articles(), "브라질"))
            if settings.collect_country_au:
                tasks.append(_safe(fetch_australia_articles(), "오스트레일리아"))
            if settings.collect_country_ru:
                tasks.append(_safe(fetch_russia_articles(), "러시아"))
            if settings.collect_country_gb:
                tasks.append(_safe(fetch_uk_articles(), "영국"))
            if settings.collect_country_no:
                tasks.append(_safe(fetch_norway_articles(), "노르웨이"))
            if settings.collect_country_eg:
                tasks.append(_safe(fetch_egypt_articles(), "이집트"))
            if settings.collect_country_ir:
                tasks.append(_safe(fetch_iran_articles(), "이란"))

            if tasks:
                results = await asyncio.gather(*tasks)
                all_articles = [a for result in results for a in result]

            await context.close()
            await browser.close()
    except Exception as e:
        logger.error(f"[collect] 브라우저 실행 단계 실패: {e}")

    total_elapsed = time.perf_counter() - total_start
    logger.info("[collect] 전체 %d건 | 총 소요: %s", len(all_articles), _fmt(total_elapsed))
    return all_articles
