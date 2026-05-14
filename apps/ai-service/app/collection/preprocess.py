"""
수집된 Article 리스트를 정제하고 BERTopic 입력용 clean_text를 생성한다.
ETL 파이프라인의 Transform 단계.
"""
import logging
import re

from app.collection.models import Article

logger = logging.getLogger("ai_service")

# paraphrase-multilingual-MiniLM-L12-v2 최대 128 토큰 예산 내에서
# 제목 2회 반복 후 남은 공간에 채울 본문 최대 글자 수 (언어별)
_CONTENT_MAX_CHARS: dict[str, int] = {
    "ko": 100,
    "ja": 100,
    "en": 250,
    "ar": 150,
}
_CONTENT_MAX_CHARS_DEFAULT = 150


def _strip_leading_noise(text: str, lang: str) -> str:
    """본문 도입부 노이즈 제거: 바이라인, 출처 태그, 이메일 주소"""
    # 공통: 이메일 주소
    text = re.sub(r"[\w.+-]+@[\w.-]+", "", text)

    if lang == "ko":
        # [서울=뉴시스], [베이징 AFP=연합] 형태 출처 태그
        text = re.sub(r"^\[.*?\]\s*", "", text)
        # "홍길동 기자", "홍길동 특파원" 바이라인
        text = re.sub(r"^[가-힣\s]{2,8}\s+기자\s*", "", text)
        text = re.sub(r"^[가-힣\s]{2,8}\s+특파원\s*", "", text)
    elif lang == "en":
        # (CNN) / (Reuters) / (AP) 형태 출처 태그
        text = re.sub(r"^\([A-Z][A-Za-z\s]+\)\s*", "", text)
        # "By John Smith, CNN\n" 형태 바이라인
        text = re.sub(r"^By\s+[\w\s,.\-]{5,60}[\r\n]+", "", text)

    return text.strip()


def _trim_to_sentence_boundary(text: str, max_chars: int) -> str:
    """max_chars 이내에서 마지막 완전한 문장 경계까지 반환"""
    if len(text) <= max_chars:
        return text

    boundary = re.compile(r"[.!?。！？]\s")
    last_end = 0
    for m in boundary.finditer(text[:max_chars]):
        last_end = m.end()

    return text[:last_end].strip() if last_end > 0 else text[:max_chars].strip()


def _build_clean_text(title: str, content: str, lang: str) -> str:
    """
    제목 2회 반복 + 노이즈 제거된 본문 앞부분.
    제목 반복은 128 토큰 예산 내에서 주제 신호를 강화하기 위함.
    """
    max_chars = _CONTENT_MAX_CHARS.get(lang, _CONTENT_MAX_CHARS_DEFAULT)
    clean_content = _trim_to_sentence_boundary(
        _strip_leading_noise(content, lang), max_chars
    )
    return f"{title} {title} {clean_content}".strip()


# 제목 기반 노이즈 필터: 언어별 운세·점성술 키워드를 제목에 포함한 기사 제거
_NOISE_TITLE_KEYWORDS: dict[str, list[str]] = {
    "ar": ["أبراج", "حظك اليوم", "حظ اليوم", "توقعات الأبراج", "برج اليوم"],
    "ko": ["오늘의 운세", "별자리 운세", "오늘의 별자리"],
    "ja": ["今日の運勢", "星座占い", "血液型占い"],
    "en": [],
}


def _is_noise_article(article: Article) -> bool:
    keywords = _NOISE_TITLE_KEYWORDS.get(article.lang, [])
    return any(kw in article.title for kw in keywords)


def preprocess_articles(articles: list[Article]) -> list[Article]:
    # 1. URL 기준 중복 제거
    seen: set[str] = set()
    deduped = []
    for a in articles:
        if a.url not in seen:
            seen.add(a.url)
            deduped.append(a)

    # 2. 본문 40자 이하 제거 (광고, 동영상, 사진 기사)
    filtered = [a for a in deduped if a.content and len(a.content) > 40]

    # 3. 노이즈 카테고리 제거 (운세·점성술 등 뉴스 서비스 부적합 기사)
    noise_filtered = [a for a in filtered if not _is_noise_article(a)]
    noise_removed = len(filtered) - len(noise_filtered)
    if noise_removed:
        logger.info("[preprocess] 노이즈 카테고리 제거: %d건", noise_removed)

    logger.info(
        "[preprocess] %d → 중복제거 %d → 단문제거 %d → 노이즈제거 %d",
        len(articles), len(deduped), len(filtered), len(noise_filtered),
    )

    filtered = noise_filtered

    # 3. clean_text 생성: 제목 2회 반복 + 노이즈 제거 본문 앞부분
    # Pydantic v2 frozen 모델이라 직접 할당 불가 → model_copy()로 업데이트
    result = []
    for a in filtered:
        clean = _build_clean_text(a.title, a.content, a.lang)
        result.append(a.model_copy(update={"clean_text": clean}))

    return result


def group_by_country(articles: list[Article]) -> dict[str, list[Article]]:
    """국가코드 기준으로 분리 — 클러스터링은 나라별로 따로 돌리기 때문"""
    groups: dict[str, list[Article]] = {}
    for a in articles:
        groups.setdefault(a.country_code, []).append(a)
    return groups
