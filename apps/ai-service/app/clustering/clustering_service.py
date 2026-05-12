import logging
import time
import numpy as np
import re
from app.db.postgres import get_connection
from psycopg2.extras import execute_values
from app.db.repos.article_repo import get_raw_articles_for_clustering
from app.collection.preprocess import preprocess_articles, group_by_country
from app.clustering.embedder import embed_documents
from app.clustering.cluster_builder import build_issue_clusters
from app.collection.models import Article
from app.core.llm.gemini_client import GeminiClient
from app.collection.gnews_fetcher import GNewsFetcher
import asyncio
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.metrics import silhouette_score

logger = logging.getLogger("ai_service")

ANALYZING_PLACEHOLDER_TITLE = "이슈 분석 중"
COUNTRY_NAME_BY_LANGUAGE = {
    "ko": "한국",
    "ja": "일본",
    "en": "미국",
    "ar": "사우디아라비아",
}
FALLBACK_CATEGORY_TITLE = {
    "business": "경제 이슈",
    "economy": "경제 이슈",
    "politics": "정치 이슈",
    "world": "국제 이슈",
    "technology": "기술 이슈",
    "tech": "기술 이슈",
    "science": "과학 이슈",
    "health": "보건 이슈",
    "sports": "스포츠 이슈",
    "entertainment": "문화 이슈",
    "culture": "문화 이슈",
    "lifestyle": "생활 이슈",
}


def _fmt(seconds: float) -> str:
    m, s = divmod(int(seconds), 60)
    return f"{m}분 {s}초" if m else f"{s}초"


def _normalize_generated_text(value: str | None) -> str:
    return re.sub(r"\s+", " ", str(value or "").strip().strip("\"'“”‘’"))


def _has_korean(value: str) -> bool:
    return bool(re.search(r"[가-힣]", value))


def _is_placeholder_title(value: str) -> bool:
    normalized = _normalize_generated_text(value)
    return not normalized or normalized == ANALYZING_PLACEHOLDER_TITLE


def _resolve_generated_headline(value: str | None) -> str | None:
    headline = _normalize_generated_text(value)
    if _is_placeholder_title(headline) or not _has_korean(headline):
        return None
    return headline[:60]


def _dominant_category(articles: list[Article]) -> str:
    category_counts: dict[str, int] = {}
    for article in articles:
        category = _normalize_generated_text(getattr(article, "category", ""))
        if not category:
            continue
        category_counts[category.lower()] = category_counts.get(category.lower(), 0) + 1

    if not category_counts:
        return "주요 이슈"

    category = max(category_counts.items(), key=lambda item: item[1])[0]
    return FALLBACK_CATEGORY_TITLE.get(category, "주요 이슈")


def _make_fallback_issue_title(
    country_code: str,
    issue_articles: list[Article],
    used_titles: set[str],
) -> str:
    country_name = COUNTRY_NAME_BY_LANGUAGE.get(country_code, country_code.upper())
    base_title = f"{country_name} {_dominant_category(issue_articles)}"
    title = base_title
    suffix = 2

    while title in used_titles:
        title = f"{base_title} {suffix}"
        suffix += 1

    return title


def _resolve_issue_title(
    res_item: dict,
    country_code: str,
    issue_articles: list[Article],
    used_titles: set[str],
) -> str:
    headline = _resolve_generated_headline(res_item.get("headline"))
    if headline:
        if headline in used_titles:
            return _make_fallback_issue_title(country_code, issue_articles, used_titles)
        return headline

    fallback_title = _make_fallback_issue_title(country_code, issue_articles, used_titles)
    logger.warning(
        "[clustering] [%s] Gemini 제목 생성 실패 또는 검증 실패 — fallback_title='%s'",
        country_code,
        fallback_title,
    )
    return fallback_title


def _resolve_search_query(
    res_item: dict,
    issue_articles: list[Article],
    fallback_title: str,
) -> str:
    search_query = _normalize_generated_text(res_item.get("search_query"))
    if search_query and not _is_placeholder_title(search_query):
        return search_query

    for article in issue_articles:
        title = _normalize_generated_text(getattr(article, "title", ""))
        if title:
            return " ".join(title.split()[:8])

    return fallback_title


def build_sub_clusters(articles: list, embeddings: np.ndarray):
    """
    특정 ROOT 이슈 내의 기사들을 대상으로 2차 군집화(SUB)를 수행하는 함수입니다.

    Args:
        articles (list): 1차 군집 기사 + GNews 추가 수집 기사가 합쳐진 Article 객체 리스트
        embeddings (np.ndarray): 위 기사들에 대응하는 임베딩 벡터 배열 (N x Vector_Size)

    Returns:
        dict: {서브_라벨_번호: [기사_인덱스_리스트]} 형태의 결과
    """
    from sklearn.cluster import DBSCAN

    # 1. 데이터가 너무 적으면 군집화를 할 수 없으므로 빈 결과 반환
    if len(articles) < 2:
        logger.info("[sub-clustering] 기사 수가 너무 적어 군집화를 건너뜁니다.")
        return {}

    # 2. DBSCAN 모델 설정
    # eps: 기사 간의 '코사인 거리'가 0.32 이내면 같은 이슈로 묶음 (값이 작을수록 엄격함)
    # min_samples: 최소 2개 이상의 기사가 모여야 하나의 'SUB 이슈'로 인정
    clustering_model = DBSCAN(eps=0.32, min_samples=2, metric="cosine")

    # 3. 군집화 실행
    # labels에는 각 기사별로 소속된 그룹 번호가 매겨짐 (예: [0, 0, 1, -1, 0, 1...])
    # -1은 어디에도 속하지 못한 '노이즈' 기사를 의미함
    labels = clustering_model.fit_predict(embeddings)

    # 4. 결과를 딕셔너리 형태로 예쁘게 정리
    clusters = {}
    for idx, label in enumerate(labels):
        # 노이즈(-1)는 서브 이슈로 만들지 않고 버림
        if label == -1:
            continue

        if label not in clusters:
            clusters[label] = []

        # 해당 그룹 번호에 기사의 인덱스(번호)를 추가
        clusters[label].append(idx)

    total = len(labels)
    noise_count = int((labels == -1).sum())
    noise_ratio = noise_count / total if total else 0
    cluster_count = len(clusters)
    valid_mask = labels != -1
    sil_score = None
    if valid_mask.sum() >= 2 and cluster_count >= 2:
        sil_score = silhouette_score(embeddings[valid_mask], labels[valid_mask], metric="cosine")

    logger.info(
        "[sub-cluster-metric] 전체 %d건 | SUB %d개 | 노이즈 %d건(%.1f%%) | Silhouette %.3f",
        total, cluster_count, noise_count, noise_ratio * 100,
        sil_score if sil_score is not None else float("nan"),
    )

    # 예: {0: [0, 1, 4], 1: [2, 5]} -> 0번 그룹에 0,1,4번 기사가 모였다는 뜻
    return clusters

async def run_clustering_pipeline(min_article_count: int = 50, limit: int = 2000, run_id: int | None = None):
    pipeline_start = time.perf_counter()
    logger.info("[pipeline] 비동기 통합 파이프라인 시작")
    COUNTRY_MAP = COUNTRY_NAME_BY_LANGUAGE
    COUNTRY_ISO_MAP = {"ko": "KR", "ja": "JP", "en": "US", "ar": "SA"}

    from app.core.config import settings
    vis_enabled = settings.clustering_visualization_enabled

    gemini = GeminiClient()
    gnews_fetcher = GNewsFetcher(max_results=50)

    with get_connection() as conn:
        raw_data = get_raw_articles_for_clustering(conn, limit=limit)
        if not raw_data or len(raw_data) < min_article_count:
            logger.info("[pipeline] 중단: 기사 수 부족.")
            return None
        logger.info("[1단계] RAW 기사 %d건 로드 완료", len(raw_data))

        articles = [
            Article(
                id=d['id'], title=d['title'], content=d['content'], url=d['url'],
                category=d['category'], published_at=d['published_at'],
                collected_at=d['collected_at'], source_name=d.get('source_name', ''),
                country=COUNTRY_MAP.get(d['lang'], "미지정"),
                country_code=d['lang'], lang=d['lang']
            ) for d in raw_data
        ]

        preprocessed_articles = preprocess_articles(articles)
        grouped_articles = group_by_country(preprocessed_articles)

        t = time.perf_counter()
        logger.info("[2단계] 임베딩 생성 시작 (국가별)")
        embeddings_dict = {c: embed_documents([a.clean_text for a in arts]) for c, arts in grouped_articles.items()}
        logger.info("[2단계] 임베딩 생성 완료 (소요: %s)", _fmt(time.perf_counter() - t))

        t = time.perf_counter()
        logger.info("[3단계] 1차 클러스터링 시작 (BERTopic + HDBSCAN)")
        cluster_output = build_issue_clusters(grouped_articles, embeddings_dict)
        logger.info("[3단계] 1차 클러스터링 완료 (소요: %s)", _fmt(time.perf_counter() - t))

        from datetime import datetime as _dt
        vis_run_dir = _dt.now().strftime("%Y%m%d_%H%M") if vis_enabled else None

        try:
            with conn.cursor() as cur:
                from app.db.repos.issue_repo import create_pipeline_run
                if run_id is None:
                    run_id = create_pipeline_run(cur)
                total_article_count = 0
                for country_code, data in cluster_output.items():
                    country_start = time.perf_counter()
                    article_update_data = []
                    if len(grouped_articles[country_code]) < 10:
                        continue

                    iso2_code = COUNTRY_ISO_MAP.get(country_code, country_code.upper())
                    cur.execute("SELECT id FROM countries WHERE iso2 = %s", (iso2_code,))
                    res = cur.fetchone()
                    country_id = res[0] if res else None

                    valid_issues_data = [i for i in data['results'] if i.article_count >= 3]

                    t = time.perf_counter()
                    logger.info("[4단계] [%s] ROOT 이슈 이름 생성 중 (Gemini) — %d개", country_code, len(valid_issues_data))
                    batch_payload = [{"country": country_code,
                                      "titles": [grouped_articles[country_code][idx].title for idx in
                                                 issue.article_indices[:10]]} for issue in valid_issues_data]
                    summarized_titles = gemini.summarize_all_issues(batch_payload)
                    logger.info("[4단계] [%s] ROOT 이슈 이름 생성 완료 (소요: %s)", country_code, _fmt(time.perf_counter() - t))

                    t = time.perf_counter()
                    logger.info("[5단계] [%s] GNews 보강 수집 시작 (병렬)", country_code)
                    fetch_tasks = []
                    issue_final_titles = []
                    used_issue_titles: set[str] = set()

                    for idx, issue_data in enumerate(valid_issues_data):
                        # Gemini 응답(summarized_titles)에서 해당 이슈의 결과물 가져오기
                        res_item = summarized_titles[idx] if summarized_titles and idx < len(summarized_titles) else {}
                        issue_articles = [
                            grouped_articles[country_code][article_idx]
                            for article_idx in issue_data.article_indices
                        ]

                        # 1. 화면 및 DB 저장용 한국어 제목
                        title = _resolve_issue_title(
                            res_item,
                            country_code,
                            issue_articles,
                            used_issue_titles,
                        )
                        issue_final_titles.append(title)
                        used_issue_titles.add(title)

                        # 2. GNews 검색용 현지어 키워드
                        search_keyword = _resolve_search_query(
                            res_item,
                            issue_articles,
                            title,
                        )

                        if issue_data.article_count < 50:
                            fetch_tasks.append(
                                gnews_fetcher.fetch_by_keywords(keywords=[search_keyword], lang=country_code, country=iso2_code))
                        else:
                            fetch_tasks.append(None)

                    async def safe_fetch(task):
                        if task is None:
                            return []
                        return await task

                    extra_raw_list = await asyncio.gather(*(safe_fetch(t) for t in fetch_tasks))

                    total_gnews = sum(len(r) for r in extra_raw_list)
                    logger.info("[5단계] [%s] GNews 보강 완료 — +%d건 (소요: %s)", country_code, total_gnews, _fmt(time.perf_counter() - t))

                    vis_topic_titles = {
                        issue_data.topic_id: f"Top {issue_data.rank}: {issue_final_titles[idx]} ({issue_data.article_count}건)"
                        for idx, issue_data in enumerate(valid_issues_data)
                    }
                    vis_topic_keywords = {
                        issue_data.topic_id: issue_data.keywords
                        for issue_data in valid_issues_data
                    }
                    # Top 10 밖 군집도 BERTopic 모델에서 키워드 추출
                    top_topic_ids = set(vis_topic_keywords.keys())
                    bertopic_model = cluster_output[country_code]["model"]
                    for tid in set(t for t in cluster_output[country_code]["topics"] if t != -1):
                        if tid not in top_topic_ids:
                            topic_info = bertopic_model.get_topic(tid) or []
                            if topic_info:
                                vis_topic_keywords[tid] = " ".join(w for w, _ in topic_info[:5])
                    second_vis_data: list[dict] = []

                    t = time.perf_counter()
                    sub_total = 0
                    logger.info("[6단계] [%s] 2차 클러스터링 + DB 저장 시작 (DBSCAN)", country_code)

                    for idx, (issue_data, extra_raw) in enumerate(zip(valid_issues_data, extra_raw_list)):
                        final_title = issue_final_titles[idx]
                        cur_arts = [grouped_articles[country_code][i] for i in issue_data.article_indices]
                        cur_embs = embeddings_dict[country_code][issue_data.article_indices]

                        if extra_raw:
                            pre_extra = preprocess_articles(extra_raw)
                            if pre_extra:
                                extra_embs = embed_documents([a.clean_text for a in pre_extra])
                                # 기존 기사들의 평균 벡터와 추가 기사들과 중심점 사이의 유사도 측정
                                root_centroid = np.mean(cur_embs, axis=0).reshape(1, -1)
                                similarities = cosine_similarity(extra_embs, root_centroid).flatten()
                                threshold = 0.7 # 임계값 (이 점수보다 낮은 기사는 노이즈로 판단)
                                valid_indices = np.where(similarities >= threshold)[0]

                                if len(valid_indices) > 0:
                                    logger.info(
                                        f"    -> [필터링] {len(extra_embs)}개 중 {len(valid_indices)}개 기사 통과 (유사도 >= {threshold})")

                                    # 통과한 기사만 기존 데이터에 병합
                                    filtered_extra_arts = [pre_extra[i] for i in valid_indices]
                                    filtered_extra_embs = extra_embs[valid_indices]

                                    try:
                                        from app.db.repos.article_repo import save_extra_articles_to_db

                                        root_category = cur_arts[0].category if cur_arts else "미분류"

                                        # 1. DB 저장 및 신규 ID 리스트 확보 (article_countries 매핑 포함)
                                        new_article_ids = save_extra_articles_to_db(cur, filtered_extra_arts,
                                                                                    country_id, root_category)

                                        # 2. Article 객체들의 id 필드를 None에서 실제 UUID로 업데이트
                                        for art, new_id in zip(filtered_extra_arts, new_article_ids):
                                            art.id = new_id

                                        logger.info(f"    -> [영속화 성공] 보강 기사 {len(new_article_ids)}건 DB 등록 완료")
                                    except Exception as e:
                                        logger.error(f"    -> [영속화 에러] 보강 기사 저장 중 오류 발생 (무시하고 진행): {e}")

                                    cur_arts += filtered_extra_arts
                                    cur_embs = np.vstack([cur_embs, filtered_extra_embs])
                                else:
                                    logger.warning(f"    -> [경고] 보강 수집된 기사가 ROOT 이슈와 연관성이 낮아 모두 제외되었습니다.")

                        sub_clusters = build_sub_clusters(cur_arts, cur_embs)
                        sub_total += len(sub_clusters)
                        cur.execute(
                            "INSERT INTO issues (issue_type, title_ko, representative_country_id, pipeline_run_id, hot_score, article_count, embedding) VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING id",
                            ('ROOT', final_title, country_id, run_id,
                             (len(cur_arts) / len(grouped_articles[country_code])) * 100, len(cur_arts),
                             np.mean(cur_embs, axis=0).tolist()))
                        root_id = cur.fetchone()[0]

                        art_to_issue_map = {i: root_id for i in range(len(cur_arts))}

                        sub_topic_titles_vis: dict[int, str] = {}
                        if sub_clusters:
                            sub_payload = [{"country": country_code, "titles": [cur_arts[i].title for i in indices[:5]]}
                                           for _, indices in sub_clusters.items()]
                            sub_titles_res = gemini.summarize_all_issues(sub_payload)

                            for s_idx, (sub_label, sub_indices) in enumerate(sub_clusters.items()):
                                sub_t = sub_titles_res[s_idx].get('headline', cur_arts[sub_indices[0]].title[
                                    :50]) if sub_titles_res and s_idx < len(sub_titles_res) else cur_arts[
                                    sub_indices[0]].title[:50]
                                sub_topic_titles_vis[sub_label] = f"서브 {s_idx + 1}: {sub_t} ({len(sub_indices)}건)"
                                cur.execute(
                                    "INSERT INTO issues (issue_type, title_ko, parent_id, representative_country_id, pipeline_run_id, article_count, embedding) VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING id",
                                    ('SUB', sub_t, root_id, country_id, run_id, len(sub_indices),
                                     np.mean(cur_embs[sub_indices], axis=0).tolist()))
                                sub_id = cur.fetchone()[0]
                                for art_idx in sub_indices:
                                    art_to_issue_map[art_idx] = sub_id

                        # 2차 시각화용 데이터 수집
                        sub_topics_arr = [-1] * len(cur_arts)
                        for sub_label, sub_indices in sub_clusters.items():
                            for art_idx in sub_indices:
                                sub_topics_arr[art_idx] = sub_label
                        second_vis_data.append({
                            "root_title": f"Top {idx + 1}: {final_title}",
                            "arts": list(cur_arts),
                            "embs": cur_embs.copy(),
                            "sub_topics": sub_topics_arr,
                            "sub_topic_titles": sub_topic_titles_vis,
                        })

                        root_centroid = np.mean(cur_embs, axis=0).reshape(1, -1)
                        similarities = cosine_similarity(cur_embs, root_centroid).flatten()

                        article_emb_data = []
                        issue_mapping_data = []

                        for i, art in enumerate(cur_arts):
                            if art.id:
                                assigned_id = art_to_issue_map[i]
                                score = float(similarities[i])

                                # 1. 원본 기사 테이블: 임베딩 벡터 저장용
                                article_emb_data.append((cur_embs[i].tolist(), str(art.id)))

                                # 2. 매핑 테이블: 이슈 <-> 기사 연결 (유사도 점수 포함)
                                issue_mapping_data.append((str(assigned_id), str(art.id), score))

                            # 임베딩 업데이트
                        if article_emb_data:
                            execute_values(
                                cur,
                                "UPDATE articles AS a SET embedding = v.emb::vector FROM (VALUES %s) AS v(emb, id) WHERE a.id = v.id::uuid",
                                article_emb_data
                            )

                            # 매핑 데이터 Insert
                        if issue_mapping_data:
                            execute_values(
                                cur,
                                "INSERT INTO issue_articles (issue_id, article_id, cluster_score) VALUES %s ON CONFLICT (issue_id, article_id) DO NOTHING",
                                issue_mapping_data
                            )

                        total_article_count += len(issue_mapping_data)
                    conn.commit()
                    logger.info(
                        "[6단계] [%s] 2차 클러스터링 + DB 저장 완료 — ROOT %d개 / SUB %d개 / 기사 %d건 (소요: %s)",
                        country_code, len(valid_issues_data), sub_total, len(article_update_data), _fmt(time.perf_counter() - t)
                    )

                    # 국가별 통합 시각화 (1차 + 2차)
                    if vis_enabled:
                        try:
                            from app.clustering.visualizer import visualize_full_analysis
                            visualize_full_analysis(
                                articles=grouped_articles[country_code],
                                embeddings=embeddings_dict[country_code],
                                first_topics=cluster_output[country_code]["topics"],
                                first_topic_titles=vis_topic_titles,
                                first_topic_keywords=vis_topic_keywords,
                                second_data=second_vis_data,
                                country_name=COUNTRY_MAP.get(country_code, country_code.upper()),
                                run_id=run_id,
                                run_dir=vis_run_dir,
                            )
                        except Exception as e:
                            logger.warning("[visualizer] 시각화 생성 실패 (무시하고 진행): %s", e)

                    logger.info("[pipeline] [%s] 전체 처리 완료 (소요: %s)", country_code, _fmt(time.perf_counter() - country_start))

        except Exception as e:
            conn.rollback()
            logger.error(f"실패: {e}")
            raise e

    logger.info("[pipeline] 전체 파이프라인 완료 (총 소요: %s)", _fmt(time.perf_counter() - pipeline_start))
    return cluster_output, run_id


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    logger.info("=== 🌍 국가별/이슈별 상세 군집 결과 리포트 🌍 ===")

    ISO2_MAP = {"ko": "KR", "ja": "JP", "en": "US", "ar": "SA"}

    try:
        # asyncio.run을 사용하여 최상위에서 한 번만 호출
        result, actual_run_id = asyncio.run(run_clustering_pipeline(limit=3000, min_article_count=50))

        if result:
            with get_connection() as conn:
                with conn.cursor() as cur:
                    run_id = actual_run_id

                    cur.execute("SELECT count(*) FROM issues WHERE pipeline_run_id = %s", (run_id,))
                    total_issues = cur.fetchone()[0]
                    print(f"\n📊 [DB 확인] 이번 실행({run_id})으로 총 {total_issues}개의 이슈가 저장되었습니다.")

                    for lang_code in result.keys():
                        target_iso2 = ISO2_MAP.get(lang_code, lang_code.upper())
                        cur.execute("""
                                    SELECT r.title_ko, (SELECT COUNT(*) FROM issues s WHERE s.parent_id = r.id)
                                    FROM issues r
                                             JOIN countries c ON r.representative_country_id = c.id
                                    WHERE r.pipeline_run_id = %s
                                      AND r.issue_type = 'ROOT'
                                      AND c.iso2 = %s
                                    ORDER BY r.id ASC
                                    """, (run_id, target_iso2))

                        rows = cur.fetchall()
                        print(f"\n📍 국가: {lang_code.upper()} ({target_iso2})")
                        print("-" * 35)

                        if not rows:
                            print("생성된 이슈가 없습니다.")
                        else:
                            for i, (title, sub_cnt) in enumerate(rows, 1):
                                print(f"이슈 {i:<2} : {title[:20]}... [SUB {sub_cnt:>2}개]")

                        print("-" * 35)
        else:
            logger.warning("⚠️ 처리된 데이터가 없습니다.")

    except Exception as e:
        logger.error(f"❌ 에러 발생: {e}", exc_info=True)
