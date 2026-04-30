"""
수집된 Article 리스트를 정제하고 BERTopic 입력용 clean_text를 생성한다.
ETL 파이프라인의 Transform 단계.
"""
import logging

from app.collection.models import Article

logger = logging.getLogger("ai_service")


def preprocess_articles(articles: list[Article]) -> list[Article]:
    if articles:
        logger.info(f"샘플 본문 확인: '{articles[0].content[:50]}...' (길이: {len(articles[0].content)})")

    # 1. URL 기준 중복 제거
    seen: set[str] = set()
    deduped = []
    for a in articles:
        if a.url not in seen:
            seen.add(a.url)
            deduped.append(a)

    # 2. 본문 40자 이하 제거 (광고, 동영상, 사진 기사)
    filtered = [a for a in deduped if a.content and len(a.content) > 40]

    logger.info(
        "[preprocess] %d → 중복제거 %d → 단문제거 %d",
        len(articles), len(deduped), len(filtered),
    )

    # 3. clean_text 생성 (title + content 합치기)
    # Pydantic v2 frozen 모델이라 직접 할당 불가 → model_copy()로 업데이트
    result = []
    for a in filtered:
        clean = f"{a.title.strip()} {a.content.strip()}".strip()
        result.append(a.model_copy(update={"clean_text": clean}))

    return result


def group_by_country(articles: list[Article]) -> dict[str, list[Article]]:
    """국가코드 기준으로 분리 — 클러스터링은 나라별로 따로 돌리기 때문"""
    groups: dict[str, list[Article]] = {}
    for a in articles:
        groups.setdefault(a.country_code, []).append(a)
    return groups
