"""
4개국 수집기를 순차 await로 호출해서 하나의 Article 리스트로 합친다.
순차 실행 이유: Playwright 인스턴스를 동시에 여러 개 띄우면 메모리 폭증.
각 소스가 실패해도 나머지는 계속 실행한다.
asyncio.run() 사용 금지 — FastAPI event loop와 충돌.
"""
import logging

from app.collection.models import Article
from app.collection.sources.japan import fetch_japan_articles
from app.collection.sources.arab import fetch_arab_articles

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

    japan = await _safe(fetch_japan_articles(), "일본")
    arab  = await _safe(fetch_arab_articles(),  "아랍")

    # korea, usa는 한정희님 sources 파일 완성 후 아래 주석 해제
    # from app.collection.sources.korea import fetch_korea_articles
    # from app.collection.sources.usa import fetch_usa_articles
    # korea = await _safe(fetch_korea_articles(), "한국")
    # usa   = await _safe(fetch_usa_articles(),   "미국")

    all_articles = japan + arab  # + korea + usa
    logger.info("[collect] 전체 %d건", len(all_articles))
    return all_articles
