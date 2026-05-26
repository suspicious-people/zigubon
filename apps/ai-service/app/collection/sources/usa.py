import asyncio
import logging
from datetime import datetime, timezone
from bs4 import BeautifulSoup
from app.collection.models import Article
from app.db.repos.article_repo import find_existing_article_urls

logger = logging.getLogger("ai_service")

_CNN_SECTIONS = [
    ("Politics", "https://edition.cnn.com/politics"),
    ("Business", "https://edition.cnn.com/business"),
    ("Health", "https://edition.cnn.com/health"),
    ("Tech", "https://edition.cnn.com/business/tech"),
    ("Science", "https://edition.cnn.com/science")
]

# GNews 초기 수집용 광역 토픽 키워드 (CNN 단일 소스의 주제 편중 보완)
_GNEWS_INITIAL_TOPICS = [
    ("Politics",     "Trump White House Congress"),
    ("Economy",      "US economy jobs inflation"),
    ("Technology",   "US technology AI Silicon Valley"),
    ("Health",       "US health FDA medicine"),
    ("Environment",  "US climate environment"),
    ("ForeignPolicy","US foreign policy diplomacy"),
    ("Immigration",  "US immigration border"),
    ("Crime",        "US crime law enforcement"),
    ("Education",    "US education university"),
    ("Science",      "US science NASA space"),
]


async def _fetch_section(context, section_name: str, section_url: str, per_section: int, collected_at: datetime) -> list[Article]:
    """단일 섹션 수집 (병렬 실행용). 전용 페이지 생성 후 반환 시 닫음."""
    page = await context.new_page()
    results: list[Article] = []

    try:
        logger.info(f"[usa] CNN {section_name} 섹션 진입 중...")
        await page.goto(section_url, wait_until="domcontentloaded", timeout=45000)
        for _ in range(5):
            await page.mouse.wheel(0, 2000)
            await asyncio.sleep(1.5)

        hrefs_data = await page.eval_on_selector_all(
            "a",
            "elements => elements.map(el => ({ href: el.href, text: el.innerText.trim() }))"
        )

        unique_urls = []
        _SKIP = ("/videos/", "/live-news/", "/gallery/", "/style/", "/travel/", "/weather/",
                 "/cnn-underscored/", "/games/", "/audio/", "/watch/", "/election/")

        for item in hrefs_data:
            url, text = item['href'], item['text']
            if "cnn.com/" not in url:
                continue
            if len(text) < 10:
                continue
            if any(x in url for x in _SKIP):
                continue
            if url not in unique_urls:
                unique_urls.append(url)

        existing_urls = await asyncio.to_thread(find_existing_article_urls, unique_urls)
        if existing_urls:
            logger.info(
                "[usa] CNN %s 기존 URL %d건 사전 제외 / 후보 %d건",
                section_name,
                len(existing_urls),
                len(unique_urls),
            )

        section_count = 0
        for url in unique_urls:
            if url in existing_urls:
                continue
            if section_count >= per_section: break
            try:
                nav_url = url.replace("https://www.cnn.com/", "https://edition.cnn.com/")
                await page.goto(nav_url, wait_until="domcontentloaded", timeout=30000)
                body_selector = ".article__content, .article__main, [data-component-name='article-body']"
                try:
                    await page.wait_for_selector(body_selector, timeout=7000)
                except:
                    continue

                detail_soup = BeautifulSoup(await page.content(), 'html.parser')

                pub_date_meta = detail_soup.find("meta", {"property": "article:published_time"})
                if pub_date_meta:
                    real_pub_date = datetime.fromisoformat(pub_date_meta["content"].replace("Z", "+00:00")).replace(microsecond=0)
                else:
                    real_pub_date = collected_at

                source_meta = detail_soup.find("meta", {"name": "source"})
                real_source = source_meta["content"] if source_meta else "CNN"

                byline_el = detail_soup.select_one(".headline__byline, .article__byline")
                if byline_el:
                    byline_text = byline_el.get_text(strip=True).upper()
                    if "REUTERS" in byline_text:
                        real_source = "Reuters"
                    elif "ASSOCIATED PRESS" in byline_text or "AP" in byline_text:
                        real_source = "Associated Press (AP)"

                article_body = detail_soup.select_one(body_selector)
                if not article_body: continue

                for garbage in article_body.select(".ad, .source, .vjs-control-bar, .video-resource, .related-content, .featured-video"):
                    garbage.decompose()

                paragraphs = article_body.find_all(["p", "div.article__paragraph"])
                clean_paragraphs = []

                noise_patterns = [
                    "Follow us on", "Copyright ©", "All rights reserved",
                    "@cnn.com", "Sign up for", "This story has been updated",
                    "contributed to this report"
                ]

                for p in paragraphs:
                    text = p.get_text(strip=True)
                    if len(text) > 30 and not any(noise in text for noise in noise_patterns):
                        if text.startswith("By ") and len(text) < 60: continue
                        clean_paragraphs.append(text)

                full_text = " ".join(list(dict.fromkeys(clean_paragraphs)))
                title_el = detail_soup.select_one("h1.headline__text, h1#maincontent, .article__headline")

                if not title_el: continue

                results.append(Article(
                    title=title_el.get_text(strip=True),
                    content=full_text,
                    url=url,
                    category=section_name,
                    published_at=real_pub_date,
                    collected_at=collected_at,
                    source_name=real_source,
                    country="미국",
                    country_code="us",
                    lang="en"
                ))
                section_count += 1
                await asyncio.sleep(1.2)
            except Exception:
                continue

    except Exception as e:
        logger.error(f"   ❌ {section_name} 에러: {e}")
    finally:
        await page.close()

    return results


async def _fetch_gnews_topic(fetcher, category: str, keyword: str, collected_at: datetime) -> list[Article]:
    """단일 토픽 GNews 수집 (병렬 실행용)."""
    try:
        raw = await fetcher.fetch_by_keywords(keywords=[keyword], lang="en", country="us")
        result = []
        for a in raw:
            if not a.url:
                continue
            result.append(Article(
                id=None,
                title=a.title,
                content=a.content,
                url=a.url,
                category=category,
                published_at=a.published_at if isinstance(a.published_at, datetime) else collected_at,
                collected_at=collected_at,
                source_name=a.source_name,
                country="미국",
                country_code="us",
                lang="en",
            ))
        return result
    except Exception as e:
        logger.warning("[usa] GNews 초기 수집 실패 (%s): %s", category, e)
        return []


async def _fetch_gnews_initial(collected_at: datetime, per_topic: int = 10) -> list[Article]:
    """GNews API로 광역 US 토픽 병렬 초기 수집. CNN 단일 소스의 주제 편중을 보완한다."""
    from app.collection.gnews_fetcher import GNewsFetcher
    fetcher = GNewsFetcher(max_results=per_topic)

    results = await asyncio.gather(
        *[_fetch_gnews_topic(fetcher, cat, kw, collected_at) for cat, kw in _GNEWS_INITIAL_TOPICS],
        return_exceptions=True,
    )

    articles: list[Article] = []
    seen_urls: set[str] = set()
    for res in results:
        if isinstance(res, Exception):
            continue
        for a in res:
            if a.url not in seen_urls:
                seen_urls.add(a.url)
                articles.append(a)

    logger.info("[usa] GNews 초기 수집 완료: %d건", len(articles))
    return articles


async def fetch_usa_articles(context, target_count: int = 30) -> list[Article]:
    """CNN 순차 크롤링 + GNews 초기 수집 병렬 실행 후 합산 반환.
    CNN 섹션은 서버 부하 방지를 위해 순차 실행, GNews는 독립적이므로 병렬 실행.
    context는 호출자(collector)가 생성해서 전달한다.
    """
    collected_at = datetime.now(timezone.utc).replace(microsecond=0)
    per_section = max(1, target_count // len(_CNN_SECTIONS))

    # CNN 섹션 순차 수집 (서버 부하 방지)
    all_usa_data: list[Article] = []
    for name, url in _CNN_SECTIONS:
        try:
            result = await _fetch_section(context, name, url, per_section, collected_at)
            all_usa_data.extend(result)
        except Exception as e:
            logger.error("[usa] %s 수집 실패: %s", name, e)

    # GNews 초기 수집 (CNN과 독립적이므로 CNN 완료 후 병렬 실행)
    gnews_articles = await _fetch_gnews_initial(collected_at)

    # GNews 기사 중 CNN에서 이미 수집한 URL 제외
    cnn_urls = {a.url for a in all_usa_data}
    deduped_gnews = [a for a in gnews_articles if a.url not in cnn_urls]

    all_usa_data.extend(deduped_gnews)
    logger.info("[usa] 최종 수집 완료: CNN %d건 + GNews %d건 = 총 %d건",
                len(all_usa_data) - len(deduped_gnews), len(deduped_gnews), len(all_usa_data))

    return all_usa_data


def parse_usa_date(date_str: str, fallback: datetime) -> datetime:
    """CNN ISO 날짜를 UTC datetime으로 변환 (유닛 테스트용)"""
    if not date_str:
        return fallback
    try:
        return datetime.fromisoformat(date_str.replace("Z", "+00:00")).replace(microsecond=0)
    except Exception:
        return fallback


def extract_usa_source(meta_source: str, byline_text: str) -> str:
    """바이라인 텍스트 분석하여 실제 언론사 결정 (유닛 테스트용)"""
    source = meta_source if meta_source else "CNN"
    upper_byline = byline_text.upper() if byline_text else ""

    if "REUTERS" in upper_byline:
        return "Reuters"
    elif "ASSOCIATED PRESS" in upper_byline or "AP" in upper_byline:
        return "Associated Press (AP)"
    return source
