"""
New York Times (NYT) Article Search API 정밀 수집기

특징:
  - 6개 핵심 섹션(Politics, Business 등) 별로 정밀 쿼리 실행.
  - target_count를 각 섹션에 균등 배분하여 효율적으로 수집.
  - API Rate Limit을 고려한 지연 로직 및 안정적인 타입 처리 포함.
"""
import logging
import asyncio
import httpx
from datetime import datetime, timezone
from app.collection.models import Article
from app.core.config import settings

logger = logging.getLogger("ai_service")

# 6개 핵심 데스크 정의
_TARGET_DESKS = ['Politics', 'Business', 'Technology', 'Science', 'Health', 'National']

async def fetch_usa_articles(target_count: int = 30) -> list[Article]:
    collected_at = datetime.now(timezone.utc)

    try:
        count = int(target_count)
    except (ValueError, TypeError):
        count = 30

    all_articles = []

    # 2. 섹션당 가져올 페이지 계산 (NYT는 1페이지당 10건)
    articles_per_desk = count // len(_TARGET_DESKS)
    pages_per_desk = (articles_per_desk // 10) + 1

    async with httpx.AsyncClient(timeout=20.0) as client:
        for desk in _TARGET_DESKS:
            logger.info(f"[usa] '{desk}' 섹션 데이터 인출 중...")

            for page in range(pages_per_desk):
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
                            # 3. 본문 퀄리티 체크 (abstract나 lead_paragraph 활용)
                            content = d.get('abstract', '') or d.get('lead_paragraph', '')
                            if not content or len(content) < 20: continue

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

            if len(all_articles) >= count:
                break

    # 4. 최종적으로 리더님이 요청한 개수만큼만 잘라서 반환
    final_result = all_articles[:count]
    logger.info(f"✨ [usa] 수집 완료! 최종 {len(final_result)}건 확보 (필터링 전: {len(all_articles)}건)")
    return final_result