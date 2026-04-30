"""
New York Times (NYT) Article Search API 정밀 수집기

특징:
  - 6개 핵심 섹션(Politics, Business 등) 별로 정밀 쿼리 실행.
  - Playwright 대신 비동기 httpx를 사용하여 성능 최적화.
  - API Rate Limit(분당 호출 제한)을 고려한 지연 로직 및 에러 핸들링 포함.
"""
import logging
import asyncio
import httpx
from datetime import datetime, timezone
from app.collection.models import Article
from app.core.config import settings

logger = logging.getLogger("ai_service")

_TARGET_DESKS = ['Politics', 'Business', 'Technology', 'Science', 'Health', 'National']

async def fetch_usa_articles() -> list[Article]:
    collected_at = datetime.now(timezone.utc)
    all_articles = []

    async with httpx.AsyncClient(timeout=20.0) as client:
        for desk in _TARGET_DESKS:
            logger.info(f"[usa] '{desk}' 섹션 데이터 인출 중...")

            for page in range(3):
                url = "https://api.nytimes.com/svc/search/v2/articlesearch.json"
                params = {
                    "fq": f'desk:("{desk}") AND typeOfMaterials:("News")',
                    "sort": "newest",
                    "page": page,
                    "api-key": settings.nyt_api_key
                }

                try:
                    res = await client.get(url, params=params)

                    if res.status_code == 200:
                        data = res.json()
                        docs = data.get('response', {}).get('docs', [])
                        if not docs: break

                        for d in docs:
                            content = d.get('abstract', '') or d.get('lead_paragraph', '')
                            if not content: continue # 본문 없는 데이터 제외

                            all_articles.append(Article(
                                title=d.get('headline', {}).get('main', 'No Title'),
                                content=content,
                                url=d.get('web_url', ''),
                                category=desk,
                                published_at=d.get('pub_date', collected_at),
                                collected_at=collected_at,
                                source_name="New York Times",
                                country="미국",
                                country_code="us",
                                lang="en"
                            ))

                        await asyncio.sleep(12)

                    elif res.status_code == 429:
                        logger.warning(f"[usa] 한도 초과! 1분 대기 후 다음 섹션 시도...")
                        await asyncio.sleep(60)
                        break
                    else:
                        logger.error(f"[usa] API 오류: {res.status_code}")
                        break

                except Exception as e:
                    logger.error(f"[usa] 에러 발생: {e}")
                    break

    logger.info(f"✨ [usa] 수집 완료! 최종 {len(all_articles)}건 확보")
    return all_articles