"""
네이버 뉴스 섹션별 Playwright 크롤러 (최종본)

특징:
  - Playwright Stealth 설정을 통해 봇 감지 우회.
  - 섹션 메인에서 기사 리스트를 추출한 후, 상세 페이지에 접속하여 본문 전체 수집.
  - 기사 본문 내 기자 정보, 광고 등 노이즈 제거 로직 포함.
  - 섹션별 병렬 수집: context를 받아 섹션마다 독립 페이지 생성.
"""
import asyncio
import logging
import re
from datetime import datetime, timezone, timedelta
from bs4 import BeautifulSoup

from app.collection.models import Article
from app.db.repos.article_repo import find_existing_article_urls

logger = logging.getLogger("ai_service")

# 정희님의 SID 정의
_KOREA_SECTIONS = [
    ('정치', '100'), ('경제', '101'),
    ('IT/과학', '105')
    # 사회(102) 제외: 하드/소프트뉴스 혼재로 잡탕 클러스터 원인, 주요 이슈는 정치/경제서 중복 보도
]


async def _fetch_section(context, section_name: str, sid: str, target_count: int, collected_at: datetime) -> list[Article]:
    """단일 섹션 수집 (병렬 실행용). 전용 페이지 생성 후 반환 시 닫음."""
    page = await context.new_page()
    results: list[Article] = []

    try:
        logger.info(f"[korea] {section_name}({sid}) 섹션 진입 중...")
        url = f"https://news.naver.com/section/{sid}"

        await page.goto(url, wait_until="networkidle", timeout=60000)
        for _ in range(5):
            await page.mouse.wheel(0, 2000)
            await page.wait_for_timeout(1500)

        content = await page.content()
        soup = BeautifulSoup(content, 'html.parser')
        links = soup.find_all('a', href=re.compile(r"article/\d+/\d+"))

        unique_urls = []
        for a in links:
            href = a.get('href', '')
            if not href: continue
            if href.startswith('/'): full_url = f"https://news.naver.com{href}"
            elif href.startswith('http'): full_url = href
            else: full_url = f"https://n.news.naver.com/mnews/{href}"
            if full_url not in unique_urls: unique_urls.append(full_url)

        existing_urls = await asyncio.to_thread(find_existing_article_urls, unique_urls)
        if existing_urls:
            logger.info(
                "[korea] %s 기존 URL %d건 사전 제외 / 후보 %d건",
                section_name,
                len(existing_urls),
                len(unique_urls),
            )
        new_urls = [url for url in unique_urls if url not in existing_urls]

        section_count = 0
        for link in new_urls[:target_count]:
            try:
                await page.goto(link, wait_until="domcontentloaded")
                await page.wait_for_selector("#newsct_article", timeout=10000)

                detail_soup = BeautifulSoup(await page.content(), 'html.parser')

                date_el = detail_soup.find("span", attrs={"data-date-time": True})
                published_at = collected_at.replace(microsecond=0)
                if date_el:
                    raw_date_str = date_el.get('data-date-time').strip()
                    try:
                        dt_obj = datetime.strptime(raw_date_str, "%Y-%m-%d %H:%M:%S")
                        published_at = dt_obj.replace(tzinfo=timezone(timedelta(hours=9))).astimezone(timezone.utc)
                    except Exception as e:
                        logger.warning(f"      ⚠️ 날짜 변환 실패 ({raw_date_str}): {e}")

                real_source = "네이버뉴스"
                logo_el = detail_soup.select_one(".media_end_head_top_logo_img")
                press_txt = detail_soup.select_one(".media_end_head_top_press")
                if logo_el and logo_el.has_attr('alt'):
                    real_source = logo_el['alt'].strip()
                elif press_txt:
                    real_source = press_txt.get_text(strip=True)

                title_el = detail_soup.select_one("#title_area span") or \
                           detail_soup.select_one(".media_end_head_headline")
                body_el = detail_soup.select_one("#newsct_article")

                if title_el and body_el:
                    for junk in body_el.select(".byline, .article_footer, .img_desc, script, style"):
                        junk.decompose()

                    results.append(Article(
                        title=title_el.get_text(strip=True),
                        content=body_el.get_text(separator=' ', strip=True),
                        url=link,
                        category=section_name,
                        published_at=published_at,
                        collected_at=collected_at,
                        source_name=real_source,
                        country="한국",
                        country_code="kr",
                        lang="ko"
                    ))
                    section_count += 1
            except Exception as e:
                logger.warning(f"   ⚠️ 상세 페이지 파싱 실패: {link} ({e})")
                continue

        logger.info(f"   ✅ {section_name} {section_count}건 확보 완료")

    except Exception as e:
        logger.error(f"   ❌ {section_name} 에러: {e}")
    finally:
        await page.close()

    return results


async def fetch_korea_articles(context, target_count: int = 30) -> list[Article]:
    """네이버 뉴스 전 섹션 병렬 수집 후 Article 리스트 반환.
    context는 호출자(collector)가 생성해서 전달한다 (stealth 설정 포함).
    """
    collected_at = datetime.now(timezone.utc)

    section_results = await asyncio.gather(
        *[_fetch_section(context, name, sid, target_count, collected_at) for name, sid in _KOREA_SECTIONS],
        return_exceptions=True,
    )

    all_korea_data: list[Article] = []
    for i, res in enumerate(section_results):
        if isinstance(res, Exception):
            logger.error("[korea] %s 수집 실패: %s", _KOREA_SECTIONS[i][0], res)
        else:
            all_korea_data.extend(res)

    return all_korea_data


def parse_korea_date(date_str: str, fallback: datetime) -> datetime:
    """네이버 KST 시간을 UTC로 변환 (유닛 테스트용)"""
    if not date_str:
        return fallback
    try:
        dt_obj = datetime.strptime(date_str, "%Y-%m-%d %H:%M:%S")
        return dt_obj.replace(tzinfo=timezone(timedelta(hours=9))).astimezone(timezone.utc)
    except Exception:
        return fallback

def extract_korea_source(logo_el, press_txt_el) -> str:
    """로고 alt 값이나 텍스트를 통해 언론사명 결정 (유닛 테스트용)"""
    if logo_el and logo_el.has_attr('alt'):
        return logo_el['alt'].strip()
    if press_txt_el:
        return press_txt_el.get_text(strip=True) if hasattr(press_txt_el, 'get_text') else str(press_txt_el)
    return "네이버뉴스"
