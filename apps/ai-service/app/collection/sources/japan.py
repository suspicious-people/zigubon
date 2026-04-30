"""
야후재팬 뉴스 수집기

카테고리 페이지: Playwright(async) — JS 동적 렌더링이 필요해서
기사 본문 페이지: requests(sync)  — 서버사이드 렌더링이라 Playwright 불필요

국제(world) 카테고리 제외 이유:
  글로벌 이슈(이란 전쟁 등)가 일본 고유 이슈로 잡혀
  나라별 이슈 구분이 흐려지는 문제 방지
"""
import logging
import re
import time
from datetime import datetime, timezone

import requests
from bs4 import BeautifulSoup
from playwright.async_api import async_playwright

from app.collection.models import Article

logger = logging.getLogger("ai_service")

YAHOO_CATEGORY_URLS = [
    ("국내",   "https://news.yahoo.co.jp/categories/domestic"),
    ("경제",   "https://news.yahoo.co.jp/categories/business"),
    ("IT",     "https://news.yahoo.co.jp/categories/it"),
    ("과학",   "https://news.yahoo.co.jp/categories/science"),
    ("엔터",   "https://news.yahoo.co.jp/categories/entertainment"),
    ("스포츠", "https://news.yahoo.co.jp/categories/sports"),
    ("라이프", "https://news.yahoo.co.jp/categories/life"),
    ("지역",   "https://news.yahoo.co.jp/categories/local"),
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
                datetime.now().year, month, day, hour, minute, tzinfo=timezone.utc
            )
        except ValueError:
            pass
    return fallback


def _clean_content(text: str) -> str:
    """기사 본문 노이즈 제거"""
    if not text:
        return ""
    # "4/28(火) 17:23 配信" 형태의 배신 날짜 줄 제거
    text = re.sub(r'^.+?\d+/\d+\([月火水木金土日]\).+?配信\s*', "", text)
    # 관련 기사/동영상/이미지 블록 제거
    text = re.sub(r'【関連記事】.*$', "", text, flags=re.DOTALL)
    text = re.sub(r'【動画】.*$', "", text, flags=re.DOTALL)
    text = re.sub(r'（画像[：:].+?）\s*', "", text)
    return text.strip()


def _get_published_at(soup: BeautifulSoup) -> str:
    """
    기사 페이지에서 발행시각 추출 — 3단계 시도
    1. <time datetime> 태그  → 가장 정확, ISO 8601
    2. <meta property="article:published_time">
    3. 본문 내 날짜 패턴 정규식
    """
    try:
        t = soup.select_one("time[datetime]")
        if t:
            return t.get("datetime", "")
        m = soup.select_one('meta[property="article:published_time"]')
        if m:
            return m.get("content", "")
        d = re.search(
            r'(\d+)/(\d+)\([月火水木金土日]\)\s*(\d+):(\d+)',
            soup.get_text()
        )
        if d:
            mo, day, h, mi = d.groups()
            return datetime(
                datetime.now().year, int(mo), int(day), int(h), int(mi),
                tzinfo=timezone.utc
            ).isoformat()
    except Exception:
        pass
    return ""


def _get_article(url: str) -> tuple[str, str]:
    """기사 URL → (본문, 발행시각 문자열). 실패 시 ("", "") 반환"""
    try:
        res = requests.get(
            url,
            headers={"User-Agent": "Mozilla/5.0"},
            timeout=5,
        )
        soup = BeautifulSoup(res.text, "html.parser")
        article_tag = soup.select_one("article")
        content = ""
        if article_tag:
            for tag in article_tag.select("script, style, button"):
                tag.decompose()
            content = _clean_content(
                article_tag.get_text(separator=" ", strip=True)
            )
        return content, _get_published_at(soup)
    except Exception as e:
        logger.debug("[japan] 본문 크롤링 실패 %s: %s", url, e)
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


async def fetch_japan_articles() -> list[Article]:
    """야후재팬 전 카테고리 수집 후 Article 리스트 반환"""
    collected_at = datetime.now(timezone.utc)
    results: list[Article] = []

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page()

        for category, url in YAHOO_CATEGORY_URLS:
            logger.info("[japan] %s 수집 시작", category)
            url_rows = await _fetch_urls(page, url, category)
            logger.info("[japan] %s URL %d건 → 본문 크롤링", category, len(url_rows))

            for row in url_rows:
                content, pub_str = _get_article(row["url"])
                time.sleep(0.3)  # 서버 부하 방지 — 없으면 IP 차단 위험

                published_at = _parse_date(
                    pub_str or row["published_at"],
                    fallback=collected_at,
                )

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

        await browser.close()

    logger.info("[japan] 완료: %d건", len(results))
    return results
