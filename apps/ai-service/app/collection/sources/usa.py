import asyncio
import logging
import re
from datetime import datetime, timezone
from bs4 import BeautifulSoup
from app.collection.models import Article

logger = logging.getLogger("ai_service")

_CNN_SECTIONS = [
    ("Politics", "https://edition.cnn.com/politics"),
    ("Business", "https://edition.cnn.com/business"),
    ("Health", "https://edition.cnn.com/health"),
    ("Entertainment", "https://edition.cnn.com/entertainment"),
    ("Tech", "https://edition.cnn.com/business/tech"),
    ("Science", "https://edition.cnn.com/science")
]


async def _fetch_section(context, section_name: str, section_url: str, per_section: int, collected_at: datetime) -> list[Article]:
    """단일 섹션 수집 (병렬 실행용). 전용 페이지 생성 후 반환 시 닫음."""
    page = await context.new_page()
    results: list[Article] = []

    try:
        logger.info(f"[usa] CNN {section_name} 섹션 진입 중...")
        await page.goto(section_url, wait_until="domcontentloaded", timeout=45000)
        await page.mouse.wheel(0, 3000)
        await asyncio.sleep(4)

        hrefs_data = await page.eval_on_selector_all(
            "a",
            "elements => elements.map(el => ({ href: el.href, text: el.innerText.trim() }))"
        )

        unique_urls = []
        url_pattern = re.compile(r"/\d{4}/\d{2}/\d{2}/")

        for item in hrefs_data:
            url, text = item['href'], item['text']
            if url_pattern.search(url) and len(text) > 10:
                if url not in unique_urls:
                    if any(x in url for x in ["/videos/", "/live-news/", "/gallery/", "/world/"]):
                        continue
                    unique_urls.append(url)

        section_count = 0
        for url in unique_urls:
            if section_count >= per_section: break
            try:
                await page.goto(url, wait_until="domcontentloaded", timeout=30000)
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

                if not title_el or len(full_text) < 300: continue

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


async def fetch_usa_articles(context, target_count: int = 30) -> list[Article]:
    """CNN 전 섹션 병렬 수집 후 Article 리스트 반환.
    context는 호출자(collector)가 생성해서 전달한다.
    """
    collected_at = datetime.now(timezone.utc).replace(microsecond=0)
    per_section = max(1, target_count // len(_CNN_SECTIONS))

    section_results = await asyncio.gather(
        *[_fetch_section(context, name, url, per_section, collected_at) for name, url in _CNN_SECTIONS],
        return_exceptions=True,
    )

    all_usa_data: list[Article] = []
    for i, res in enumerate(section_results):
        if isinstance(res, Exception):
            logger.error("[usa] %s 수집 실패: %s", _CNN_SECTIONS[i][0], res)
        else:
            all_usa_data.extend(res)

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
