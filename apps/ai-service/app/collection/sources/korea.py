"""
네이버 뉴스 섹션별 Playwright 크롤러 (최종본)

특징:
  - Playwright Stealth 설정을 통해 봇 감지 우회.
  - 섹션 메인에서 기사 리스트를 추출한 후, 상세 페이지에 접속하여 본문 전체 수집.
  - 기사 본문 내 기자 정보, 광고 등 노이즈 제거 로직 포함.
"""
import logging
import re
from datetime import datetime, timezone, timedelta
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
    """네이버 뉴스 섹션별 수집 로직 (날짜/언론사 파싱 최종 수정본)"""
    all_korea_data = []
    collected_at = datetime.now(timezone.utc)

    for section_name, sid in _KOREA_SECTIONS:
        logger.info(f"[korea] {section_name}({sid}) 섹션 진입 중...")
        url = f"https://news.naver.com/section/{sid}"

        try:
            # 1. 섹션 페이지 접속 및 스크롤 로드
            await page.goto(url, wait_until="networkidle", timeout=60000)
            for _ in range(5):
                await page.mouse.wheel(0, 2000)
                await page.wait_for_timeout(1500)

            # 2. 기사 링크 추출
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

            # 3. 상세 페이지 본문 및 메타데이터 수집
            section_count = 0
            for link in unique_urls[:target_count]:
                try:
                    await page.goto(link, wait_until="domcontentloaded")

                    # 날짜 속성이 자바스크립트로 채워질 때까지 대기
                    await page.wait_for_selector("span[data-date-time], #newsct_article", timeout=5000)

                    # 현재 페이지의 최종 HTML 파싱
                    detail_soup = BeautifulSoup(await page.content(), 'html.parser')

                    # 실제 기사 발행일 파싱
                    date_el = detail_soup.find("span", attrs={"data-date-time": True})
                    published_at = collected_at.replace(microsecond=0)

                    if date_el:
                        raw_date_str = date_el.get('data-date-time').strip()
                        try:
                            dt_obj = datetime.strptime(raw_date_str, "%Y-%m-%d %H:%M:%S")
                            published_at = dt_obj.replace(tzinfo=timezone(timedelta(hours=9))).astimezone(timezone.utc)
                        except Exception as e:
                            logger.warning(f"      ⚠️ 날짜 변환 실패 ({raw_date_str}): {e}")

                    # 실제 언론사명 추출
                    real_source = "네이버뉴스"
                    logo_el = detail_soup.select_one(".media_end_head_top_logo_img")
                    press_txt = detail_soup.select_one(".media_end_head_top_press")

                    if logo_el and logo_el.has_attr('alt'):
                        real_source = logo_el['alt'].strip()
                    elif press_txt:
                        real_source = press_txt.get_text(strip=True)

                    # 3. 본문 및 제목 추출
                    title_el = detail_soup.select_one("#title_area span") or \
                               detail_soup.select_one(".media_end_head_headline")
                    body_el = detail_soup.select_one("#newsct_article")

                    if title_el and body_el:
                        # 본문 내 불필요한 요소(기자명, 광고 등) 제거
                        for junk in body_el.select(".byline, .article_footer, .img_desc, script, style"):
                            junk.decompose()

                        # 최종 검증 로그
                        logger.info(f"   --- [Check: KR Data] ---")
                        logger.info(f"   Source: {real_source}")
                        logger.info(f"   PubDate: {published_at} (KST->UTC)")

                        all_korea_data.append(Article(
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

    return all_korea_data


if __name__ == "__main__":
    import asyncio
    from playwright.async_api import async_playwright
    import sys
    import json

    # 로그 설정
    logging.basicConfig(level=logging.INFO, stream=sys.stdout)


    async def _final_check():
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            page = await browser.new_page()

            # 섹션별로 딱 1개씩만, 모든 컬럼을 긁어옵니다.
            articles = await fetch_korea_articles(page, target_count=1)
            await browser.close()
            return articles


    results = asyncio.run(_final_check())

    if results:
        for i, a in enumerate(results):
            # Pydantic 모델을 딕셔너리로 변환하여 모든 필드 추출
            article_dict = a.model_dump()

            print(f"🔥 [검증 {i + 1}] {article_dict['category']} 섹션 데이터 모델 전체 값")

            # 1. 메타데이터 영역
            print(f"▶ 제목(title): {article_dict['title']}")
            print(f"▶ URL(url): {article_dict['url']}")  # 마스킹 없는 풀 주소
            print(f"▶ 언론사(source_name): {article_dict['source_name']}")
            print(f"▶ 카테고리(category): {article_dict['category']}")
            print(f"▶ 발행일(published_at): {article_dict['published_at']}")
            print(f"▶ 수집일(collected_at): {article_dict['collected_at']}")

            # 2. 국가 및 언어 정보
            print(f"▶ 국가(country): {article_dict['country']}")
            print(f"▶ 국가코드(country_code): {article_dict['country_code']}")
            print(f"▶ 언어(lang): {article_dict['lang']}")

            # 3. 본문 영역 (전문 출력)
            print("-" * 20 + " [ 본문 전문 (Full Text) ] " + "-" * 20)
            print(article_dict['content'])  # 중략 없음
            print("-" * 60)

            # 4. 자동 계산 필드
            print(f"▶ 본문 글자수(content_len): {article_dict['content_len']}자")
            print(f"▶ 전처리 텍스트(clean_text): '{article_dict['clean_text']}' (현재 빈값, 전처리 단계에서 채워짐)")
            print("=" * 90)
    else:
        print("❌ 수집된 데이터가 없습니다.")