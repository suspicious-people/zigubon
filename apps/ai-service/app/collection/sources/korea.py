"""
네이버 뉴스 섹션별 Playwright 크롤러 (최종본)

특징:
  - Playwright Stealth 설정을 통해 봇 감지 우회[cite: 7].
  - 섹션 메인에서 기사 리스트를 추출한 후, 상세 페이지에 접속하여 본문 전체 수집.
  - 기사 본문 내 기자 정보, 광고 등 노이즈 제거 로직 포함.
"""
import logging
import re
from datetime import datetime, timezone
from bs4 import BeautifulSoup
from playwright.async_api import Page

from app.collection.models import Article

logger = logging.getLogger("ai_service")

# 정희님의 SID 정의
_KOREA_SECTIONS = [
    ('정치', '100'), ('경제', '101'), ('사회', '102'),
    ('생활/문화', '103'), ('IT/과학', '105')
]

async def fetch_korea_articles(page: Page, target_count: int = 30) -> list[Article]:
    """네이버 뉴스 섹션별 수집 로직 (Playwright 객체 전달받음)"""
    all_korea_data = []
    collected_at = datetime.now(timezone.utc)

    for section_name, sid in _KOREA_SECTIONS:
        logger.info(f"[korea] {section_name}({sid}) 섹션 진입 중...")
        url = f"https://news.naver.com/section/{sid}"

        try:
            # 1. 섹션 페이지 접속 및 스크롤 로드
            await page.goto(url, wait_until="networkidle", timeout=60000)
            for _ in range(2):
                await page.mouse.wheel(0, 2000)
                await page.wait_for_timeout(1500)

            # 2. 기사 링크 추출 (정규식 패턴 활용)
            content = await page.content()
            soup = BeautifulSoup(content, 'html.parser')
            links = soup.find_all('a', href=re.compile(r"article/\d+/\d+"))

            unique_urls = []
            for a in links:
                href = a.get('href', '')
                if not href: continue
                # URL 표준화
                if href.startswith('/'): full_url = f"https://news.naver.com{href}"
                elif href.startswith('http'): full_url = href
                else: full_url = f"https://n.news.naver.com/mnews/{href}"

                if full_url not in unique_urls: unique_urls.append(full_url)

            # 3. 상세 페이지 본문 수집
            section_count = 0
            for link in unique_urls[:target_count]:
                try:
                    await page.goto(link, wait_until="domcontentloaded")
                    await page.wait_for_selector("#newsct_article", timeout=5000)

                    detail_soup = BeautifulSoup(await page.content(), 'html.parser')
                    title_el = detail_soup.select_one("#title_area span") or detail_soup.select_one(".media_end_head_headline")
                    body_el = detail_soup.select_one("#newsct_article")

                    if title_el and body_el:
                        # 노이즈 제거
                        for junk in body_el.select(".byline, .article_footer, .img_desc, script, style"):
                            junk.decompose()

                        all_korea_data.append(Article(
                            title=title_el.get_text(strip=True),
                            content=body_el.get_text(separator=' ', strip=True),
                            url=link,
                            category=section_name,
                            published_at=collected_at, # 필요시 상세페이지 날짜 파싱 추가
                            collected_at=collected_at,
                            source_name="네이버뉴스",
                            country="한국",
                            country_code="kr",
                            lang="ko"
                        ))
                        section_count += 1
                except Exception:
                    continue

            logger.info(f"   ✅ {section_name} {section_count}건 확보 완료")

        except Exception as e:
            logger.error(f"   ❌ {section_name} 에러: {e}")

    return all_korea_data