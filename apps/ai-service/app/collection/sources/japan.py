"""
야후재팬 뉴스 수집기

카테고리 페이지: Playwright(async) — JS 동적 렌더링이 필요해서
기사 본문 페이지: Playwright(async) — JS로 본문을 렌더링하므로 requests로는 0자

국제(world) 카테고리 제외 이유:
  글로벌 이슈(이란 전쟁 등)가 일본 고유 이슈로 잡혀
  나라별 이슈 구분이 흐려지는 문제 방지
"""
import asyncio
import logging
import random
import re
from datetime import datetime, timezone, timedelta

from bs4 import BeautifulSoup
from playwright.async_api import async_playwright

from app.collection.models import Article
from app.db.repos.article_repo import find_existing_article_urls

logger = logging.getLogger("ai_service")

YAHOO_CATEGORY_URLS = [
    ("국내",   "https://news.yahoo.co.jp/categories/domestic"),
    ("경제",   "https://news.yahoo.co.jp/categories/business"),
    ("IT",     "https://news.yahoo.co.jp/categories/it"),
    ("과학",   "https://news.yahoo.co.jp/categories/science"),
    # 스포츠 제외: 야구 시즌 중 경기별 세분화 보도(1경기 10건+)가 전체 클러스터링 잠식
]


def _parse_date(date_str: str, fallback: datetime) -> datetime:
    """여러 형식의 날짜 문자열을 datetime으로 변환"""
    if not date_str:
        return fallback
    # ISO 8601 형식 (time 태그 datetime 속성)
    try:
        return datetime.fromisoformat(date_str.replace("Z", "+00:00"))
    except ValueError:
        pass
    # 야후재팬 카드 형식: "4/28(火) 17:23"
    m = re.search(r'(\d+)/(\d+)[^\d]+(\d+):(\d+)', date_str)
    if m:
        month, day, hour, minute = (int(x) for x in m.groups())
        try:
            return datetime(
                datetime.now().year, month, day, hour, minute,
                tzinfo=timezone(timedelta(hours=9))
            ).astimezone(timezone.utc)
        except ValueError:
            pass
    return fallback


def _clean_content(text: str) -> str:
    """기사 본문 노이즈 제거"""
    if not text:
        return ""
    # 제목+날짜+配信 헤더 제거
    text = re.sub(r'^.+?\d+/\d+\([月火水木金土日]\).+?配信\s*', "", text)
    # 사진 설명 제거
    text = re.sub(r'（画像[：:].+?）\s*', "", text)
    text = re.sub(r'[-－]\s*写真＝\S+\s*', "", text)
    text = re.sub(r'[※＊]写真[はをがのに].+?(?=\s)', "", text)
    # 페이지네이션 제거
    text = re.sub(r'前へ[\s\d]+次へ\s*\d+\s*/\s*\d+ページ\s*', "", text)
    # 리액션/보고 버튼 제거
    text = re.sub(r'記事に関する報告[\s\d]+ありがとうございます。\s*リアクションは媒体社の支援につながります。\s*', "", text)
    # 관련기사/동영상 섹션 이후 전부 제거
    text = re.sub(r'【関連記事】.*$', "", text, flags=re.DOTALL)
    text = re.sub(r'【動画】.*$', "", text, flags=re.DOTALL)
    # 최종 업데이트 푸터 제거
    text = re.sub(r'最終更新:.+$', "", text, flags=re.DOTALL)
    return text.strip()


def _get_published_at(soup: BeautifulSoup) -> str:
    """기사 페이지에서 발행시각 추출"""
    try:
        # datetime 속성이 실제 날짜 문자열인 경우만 사용
        # Yahoo Japan은 datetime="datetime" (리터럴 문자열)을 넣는 경우가 있음
        t = soup.select_one("time[datetime]")
        if t:
            val = t.get("datetime", "")
            if val and val != "datetime":
                return val

        m = soup.select_one('meta[property="article:published_time"]')
        if m:
            return m.get("content", "")

        # time 태그 텍스트에서 날짜 패턴 추출 (예: "5/3(日) 8:10")
        for time_tag in soup.select("time"):
            d = re.search(
                r'(\d+)/(\d+)\([月火水木金土日]\)\s*(\d+):(\d+)',
                time_tag.get_text(strip=True),
            )
            if d:
                mo, day, h, mi = d.groups()
                return datetime(
                    datetime.now().year, int(mo), int(day), int(h), int(mi),
                    tzinfo=timezone(timedelta(hours=9))
                ).astimezone(timezone.utc).isoformat()

        # 페이지 전체 텍스트에서 날짜 패턴 추출
        d = re.search(
            r'(\d+)/(\d+)\([月火水木金土日]\)\s*(\d+):(\d+)',
            soup.get_text()
        )
        if d:
            mo, day, h, mi = d.groups()
            return datetime(
                datetime.now().year, int(mo), int(day), int(h), int(mi),
                tzinfo=timezone(timedelta(hours=9))
            ).astimezone(timezone.utc).isoformat()
    except Exception:
        pass
    return ""


async def _get_article(page, url: str) -> tuple[str, str]:
    """Playwright로 기사 본문과 발행시각 추출. 페이지네이션 있으면 전체 수집. 실패 시 ("", "") 반환"""
    try:
        await page.goto(url, wait_until="domcontentloaded", timeout=60000)
        await page.wait_for_timeout(1500)

        chunks = []
        pub_str = ""

        while True:
            soup = BeautifulSoup(await page.content(), "html.parser")

            if not pub_str:
                pub_str = _get_published_at(soup)

            article_tag = (
                soup.select_one("article")
                or soup.select_one("div[class*='article']")
                or soup.select_one("div[class*='body']")
            )
            if article_tag:
                for tag in article_tag.select("script, style, button"):
                    tag.decompose()
                chunk = _clean_content(article_tag.get_text(separator=" ", strip=True))
                if chunk:
                    chunks.append(chunk)

            # 페이지네이션 확인: "현재 / 전체ページ" 패턴
            page_match = re.search(r'(\d+)\s*/\s*(\d+)ページ', soup.get_text())
            if not page_match or int(page_match.group(1)) >= int(page_match.group(2)):
                break

            next_btn = page.locator("a:has-text('次へ')").first
            if not await next_btn.count():
                break
            href = await next_btn.get_attribute("href")
            if not href:
                break
            if href.startswith("/"):
                href = f"https://news.yahoo.co.jp{href}"
            logger.debug("[japan] 기사 다음 페이지 이동: %s", href)
            await page.goto(href, wait_until="domcontentloaded", timeout=30000)
            await page.wait_for_timeout(1500)

        return " ".join(chunks), pub_str
    except Exception as e:
        logger.warning("[japan] 본문 크롤링 실패 %s: %s", url, e)
        return "", ""


async def _fetch_urls(page, url: str, category: str, max_pages: int = 3) -> list[dict]:
    """
    카테고리 페이지에서 URL + 제목 + 언론사 + 날짜 수집

    야후재팬 HTML 구조:
      타입 1 (일반 카드): div.sc-3ls169-0 / span.sc-fybyzc-5 / time
      타입 2 (랭킹 카드): p.sc-1t7ra5j-7 / span.sc-1t7ra5j-9 / time
    """
    articles = []
    seen: set[str] = set()

    for p_num in range(1, max_pages + 1):
        page_url = f"{url}?page={p_num}" if p_num > 1 else url
        try:
            await page.goto(page_url)
            await page.wait_for_timeout(2000)
            soup = BeautifulSoup(await page.content(), "html.parser")
        except Exception as e:
            logger.warning("[japan] 페이지 로딩 실패 %s: %s", page_url, e)
            continue

        for a in soup.select('a[href*="news.yahoo.co.jp/articles"]'):
            href = a.get("href", "")
            if not href or href in seen:
                continue

            # 타입 1 시도
            title_el  = a.select_one("div.sc-3ls169-0")
            source_el = a.select_one("span.sc-fybyzc-5")
            time_el   = a.select_one("time")

            # 타입 2 fallback
            if not title_el:
                title_el  = a.select_one("p.sc-1t7ra5j-7")
                source_el = a.select_one("span.sc-1t7ra5j-9")

            title  = title_el.get_text(strip=True)  if title_el  else ""
            source = source_el.get_text(strip=True) if source_el else ""
            pubdate = time_el.get_text(strip=True)  if time_el   else ""

            if href and title:
                seen.add(href)
                articles.append({
                    "url":          href,
                    "title":        title,
                    "source_name":  source,
                    "published_at": pubdate,
                    "category":     category,
                })

        logger.debug("[japan] %s 페이지 %d: 누적 %d건", category, p_num, len(articles))

    return articles


async def _fetch_category(page_factory, category: str, url: str, collected_at: datetime) -> list[Article]:
    """단일 카테고리 수집 (병렬 실행용). 전용 페이지 2개 생성 후 반환 시 닫음."""
    category_page = await page_factory.new_page()
    article_page  = await page_factory.new_page()
    results: list[Article] = []

    try:
        logger.info("[japan] %s 수집 시작", category)
        url_rows = await _fetch_urls(category_page, url, category)
        existing_urls = await asyncio.to_thread(
            find_existing_article_urls,
            [row["url"] for row in url_rows],
        )
        if existing_urls:
            logger.info(
                "[japan] %s 기존 URL %d건 사전 제외 / 후보 %d건",
                category,
                len(existing_urls),
                len(url_rows),
            )
        url_rows = [row for row in url_rows if row["url"] not in existing_urls]
        logger.info("[japan] %s URL %d건 → 본문 크롤링", category, len(url_rows))

        for row in url_rows:
            content, pub_str = await _get_article(article_page, row["url"])
            await asyncio.sleep(random.uniform(0.5, 1.5))

            published_at = _parse_date(pub_str or row["published_at"], fallback=collected_at)
            results.append(Article(
                title=row["title"],
                content=content,
                url=row["url"],
                category=category,
                published_at=published_at,
                collected_at=collected_at,
                source_name=row["source_name"],
                country="일본",
                country_code="jp",
                lang="ja",
            ))
    finally:
        await category_page.close()
        await article_page.close()

    return results


async def fetch_japan_articles(page_factory) -> list[Article]:
    """야후재팬 전 카테고리를 병렬 수집 후 Article 리스트 반환.
    page_factory는 호출자(collector 또는 __main__)가 생성한 Browser 또는 BrowserContext다.
    """
    collected_at = datetime.now(timezone.utc)

    category_results = await asyncio.gather(
        *[_fetch_category(page_factory, cat, url, collected_at) for cat, url in YAHOO_CATEGORY_URLS],
        return_exceptions=True,
    )

    results: list[Article] = []
    for i, res in enumerate(category_results):
        if isinstance(res, Exception):
            logger.error("[japan] %s 수집 실패: %s", YAHOO_CATEGORY_URLS[i][0], res)
        else:
            results.extend(res)

    logger.info("[japan] 완료: %d건", len(results))
    return results


if __name__ == "__main__":
    # 일본 크롤러 단독 테스트
    # 실행: PYTHONPATH=. /c/Users/SSAFY/miniforge3/python.exe app/collection/sources/japan.py
    import sys
    import pandas as pd

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(message)s",
        stream=sys.stdout,
    )

    async def _main():
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            return await fetch_japan_articles(browser)

    articles = asyncio.run(_main())

    df = pd.DataFrame([{
        "category":    a.category,
        "title":       a.title[:30],
        "source_name": a.source_name,
        "content_len": a.content_len,
        "lang":        a.lang,
        "country":     a.country,
        "published_at": str(a.published_at)[:19],
    } for a in articles])

    print("\n" + "=" * 60)
    print(f"일본 수집 결과: 총 {len(df)}건")
    print("=" * 60)

    print("\n[컬럼별 null 개수]")
    print(df.isnull().sum().to_string())

    print("\n[content_len 통계]")
    print(df["content_len"].describe().to_string())

    print("\n[카테고리별 수집 건수]")
    print(df["category"].value_counts().to_string())

    print("\n[샘플 10건]")
    pd.set_option("display.max_colwidth", 30)
    pd.set_option("display.width", 120)
    print(df.head(10).to_string(index=False))
