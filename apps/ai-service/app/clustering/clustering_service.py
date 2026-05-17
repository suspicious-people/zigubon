import logging
import os
import time
import numpy as np
import re
from app.db.postgres import get_connection
from psycopg2.extras import execute_values
from app.db.repos.article_repo import get_raw_articles_for_clustering, save_article_embeddings_by_url
from app.collection.preprocess import preprocess_articles, group_by_country
from app.clustering.embedder import embed_documents
from app.clustering.cluster_builder import build_issue_clusters
from app.collection.models import Article
from app.core.llm.gemini_client import GeminiClient
from app.collection.gnews_fetcher import GNewsFetcher
import asyncio
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.metrics import silhouette_score
from sklearn.cluster import AgglomerativeClustering
from sklearn.metrics.pairwise import cosine_distances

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


def _top_titles_by_centroid(
    indices: list[int],
    articles: list,
    embeddings: np.ndarray,
    top_n: int = 10,
) -> list[str]:
    """centroid에 가장 가까운 기사 제목 top_n개 반환. 대표성 없는 기사가 Gemini에 전달되는 것을 방지."""
    if len(indices) <= top_n:
        return [articles[i].title for i in indices]
    issue_embs = embeddings[indices]
    centroid = np.mean(issue_embs, axis=0).reshape(1, -1)
    sims = cosine_similarity(issue_embs, centroid).flatten()
    top_local = np.argsort(sims)[::-1][:top_n]
    return [articles[indices[i]].title for i in top_local]


def build_sub_clusters(articles: list, embeddings: np.ndarray, max_clusters: int = 10):
    """
    ROOT 클러스터 내 SUB 클러스터링 — HAC average linkage, cosine distance.

    threshold=0.35 (cosine_sim ≥ 0.65): ROOT(0.40)보다 타이트하게
    같은 관점·보도 각도로 묶인 기사들만 SUB로 분리.
    """
    all_indices = list(range(len(articles)))

    if len(articles) < 4:
        return {0: all_indices} if articles else {}

    dist_matrix = cosine_distances(embeddings)
    clustering_model = AgglomerativeClustering(
        n_clusters=None, distance_threshold=0.35, metric='precomputed', linkage='average'
    )
    labels = clustering_model.fit_predict(dist_matrix)

    clusters: dict[int, list[int]] = {}
    for idx, label in enumerate(labels):
        clusters.setdefault(label, []).append(idx)

    valid = {k: v for k, v in clusters.items() if len(v) >= 2}

    if not valid:
        return {0: all_indices}

    if len(valid) > max_clusters:
        valid = dict(sorted(valid.items(), key=lambda x: len(x[1]), reverse=True)[:max_clusters])

    return valid

async def run_clustering_pipeline(min_article_count: int = 50, run_id: int | None = None):
    pipeline_start = time.perf_counter()
    logger.info("[pipeline] 비동기 통합 파이프라인 시작")
    COUNTRY_MAP = COUNTRY_NAME_BY_LANGUAGE
    COUNTRY_ISO_MAP = {"ko": "KR", "ja": "JP", "en": "US", "ar": "SA"}

    from app.core.config import settings
    vis_enabled   = settings.clustering_visualization_enabled
    label_enabled = settings.clustering_labeling_enabled

    gemini = GeminiClient()
    gnews_fetcher = GNewsFetcher(max_results=50)

    with get_connection() as conn:
        raw_data = get_raw_articles_for_clustering(conn)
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

        # DB에서 로드한 임베딩 캐시 구성 (id → np.ndarray)
        embedding_cache: dict[str, np.ndarray] = {}
        # for d in raw_data:
        #     raw_emb = d.get('embedding')
        #     if raw_emb is None:
        #         continue
        #     try:
        #         if isinstance(raw_emb, str):
        #             emb = np.array([float(x) for x in raw_emb.strip('[]').split(',')], dtype=np.float32)
        #         else:
        #             emb = np.array(raw_emb, dtype=np.float32)
        #         embedding_cache[str(d['id'])] = emb
        #     except Exception:
        #         pass

        preprocessed_articles = preprocess_articles(articles)
        grouped_articles = group_by_country(preprocessed_articles)

        t = time.perf_counter()
        logger.info("[2단계] 임베딩 로드/생성 시작 (국가별)")
        embeddings_dict = {}
        for country_code, arts in grouped_articles.items():
            n = len(arts)
            full_embs = np.zeros((n, 1024), dtype=np.float32)
            missing_idx, missing_texts = [], []

            for i, art in enumerate(arts):
                art_id = str(art.id)
                if art_id in embedding_cache:
                    full_embs[i] = embedding_cache[art_id]
                else:
                    missing_idx.append(i)
                    missing_texts.append(art.clean_text)

            cached_count = n - len(missing_idx)
            if missing_texts:
                logger.info("[2단계] [%s] 새 임베딩: %d건 / 캐시 재사용: %d건", country_code, len(missing_texts), cached_count)
                new_embs = embed_documents(missing_texts)
                for local_i, global_i in enumerate(missing_idx):
                    full_embs[global_i] = new_embs[local_i]
                save_article_embeddings_by_url([arts[i] for i in missing_idx], new_embs)
            else:
                logger.info("[2단계] [%s] 전체 캐시 재사용: %d건", country_code, n)

            embeddings_dict[country_code] = full_embs
        logger.info("[2단계] 임베딩 완료 (소요: %s)", _fmt(time.perf_counter() - t))

        t = time.perf_counter()
        logger.info("[3단계] 1차 클러스터링 시작 (HAC)")
        cluster_output = build_issue_clusters(grouped_articles, embeddings_dict)
        logger.info("[3단계] 1차 클러스터링 완료 (소요: %s)", _fmt(time.perf_counter() - t))

        try:
            with conn.cursor() as cur:
                from app.db.repos.issue_repo import create_pipeline_run
                from datetime import datetime as _dt
                if run_id is None:
                    run_id = create_pipeline_run(cur)
                run_folder = _dt.now().strftime(f"%Y%m%d_PL{run_id}_%H%M")
                vis_run_dir = run_folder if vis_enabled else None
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
                    batch_payload = [
                        {
                            "country": country_code,
                            "titles": _top_titles_by_centroid(
                                issue.article_indices,
                                grouped_articles[country_code],
                                embeddings_dict[country_code],
                                top_n=10,
                            ),
                        }
                        for issue in valid_issues_data
                    ]
                    summarized_titles = gemini.summarize_all_issues(batch_payload)

                    # Gemini 폴백 비율이 절반 초과면 3초 후 재시도 (일본 등 비한국어 헤드라인 미번역 대응)
                    fallback_count = sum(
                        1 for r in summarized_titles
                        if not _has_korean(_normalize_generated_text(r.get("headline", "")))
                    ) if summarized_titles else len(batch_payload)
                    if fallback_count > len(batch_payload) // 2:
                        logger.warning(
                            "[4단계] [%s] Gemini 폴백 %d/%d — 3초 후 배치 재시도",
                            country_code, fallback_count, len(batch_payload),
                        )
                        time.sleep(3)
                        retry_titles = gemini.summarize_all_issues(batch_payload)
                        if retry_titles:
                            retry_fallback = sum(
                                1 for r in retry_titles
                                if not _has_korean(_normalize_generated_text(r.get("headline", "")))
                            )
                            if retry_fallback < fallback_count:
                                summarized_titles = retry_titles
                                logger.info(
                                    "[4단계] [%s] 재시도 성공 — 폴백 %d → %d",
                                    country_code, fallback_count, retry_fallback,
                                )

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

                        if issue_data.article_count < 25:
                            fetch_tasks.append(
                                gnews_fetcher.fetch_by_keywords(keywords=[search_keyword], lang=country_code, country=iso2_code))
                        else:
                            fetch_tasks.append(None)

                    extra_raw_list = []
                    for task in fetch_tasks:
                        if task is None:
                            extra_raw_list.append([])
                        else:
                            extra_raw_list.append(await task)
                            await asyncio.sleep(1)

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
                    # HAC 모드: Gemini 이름 확정 직후 덴드로그램 저장 (vis_enabled 무관)
                    hac_meta = cluster_output[country_code].get("hac_meta")
                    if hac_meta is not None:
                        try:
                            from app.clustering.visualizer import save_hac_dendrogram, _REPORTS_BASE
                            root_names_for_vis = {
                                issue_data.topic_id: issue_final_titles[i]
                                for i, issue_data in enumerate(valid_issues_data)
                            }
                            dend_dir = os.path.join(_REPORTS_BASE, run_folder)
                            save_hac_dendrogram(
                                hac_meta=hac_meta,
                                root_names=root_names_for_vis,
                                country_name=COUNTRY_MAP.get(country_code, country_code.upper()),
                                run_dir=dend_dir,
                            )
                        except Exception as _e:
                            logger.warning("[hac-vis] 덴드로그램 생성 실패 (무시): %s", _e)

                    second_vis_data: list[dict] = []

                    t = time.perf_counter()
                    sub_total = 0
                    logger.info("[6단계] [%s] 2차 클러스터링 + DB 저장 시작 (HAC)", country_code)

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
                                threshold = 0.75 # 임계값 (이 점수보다 낮은 기사는 노이즈로 판단)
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

                        sub_texts = [f"{a.title} {a.content}".strip() for a in cur_arts]
                        sub_content_embs = embed_documents(sub_texts)
                        sub_clusters = build_sub_clusters(cur_arts, sub_content_embs)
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
                            sub_payload = [
                                {
                                    "country": country_code,
                                    "titles": _top_titles_by_centroid(
                                        indices,
                                        cur_arts,
                                        sub_content_embs,
                                        top_n=5,
                                    ),
                                }
                                for _, indices in sub_clusters.items()
                            ]
                            sub_titles_res = gemini.summarize_all_issues(sub_payload, root_title=final_title)

                            for s_idx, (sub_label, sub_indices) in enumerate(sub_clusters.items()):
                                raw_sub = sub_titles_res[s_idx] if sub_titles_res and s_idx < len(sub_titles_res) else {}
                                sub_t = _resolve_generated_headline(raw_sub.get('headline')) or f"{final_title} 세부 이슈 {s_idx + 1}"
                                sub_topic_titles_vis[sub_label] = f"서브 {s_idx + 1}: {sub_t} ({len(sub_indices)}건)"
                                cur.execute(
                                    "INSERT INTO issues (issue_type, title_ko, parent_id, representative_country_id, pipeline_run_id, article_count, embedding) VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING id",
                                    ('SUB', sub_t, root_id, country_id, run_id, len(sub_indices),
                                     np.mean(sub_content_embs[sub_indices], axis=0).tolist()))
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
                            "topic_id": issue_data.topic_id,
                            "original_count": len(issue_data.article_indices),
                        })

                        # 1. 일단 모든 기사에 대해 ROOT 중심점 기준 유사도 계산
                        root_centroid = np.mean(cur_embs, axis=0).reshape(1, -1)
                        root_similarities = cosine_similarity(cur_embs, root_centroid).flatten()

                        # 기본 점수표 생성
                        final_scores = {i: float(root_similarities[i]) for i in range(len(cur_arts))}

                        # 2. 서브 이슈(SUB)가 있다면, 해당 기사들은 SUB 중심점 기준으로 점수 덮어쓰기
                        if sub_clusters:
                            for sub_label, sub_indices in sub_clusters.items():
                                sub_slice = sub_content_embs[sub_indices]
                                sub_centroid = np.mean(sub_slice, axis=0).reshape(1, -1)
                                sub_similarities = cosine_similarity(sub_slice, sub_centroid).flatten()

                                for arr_idx, art_idx in enumerate(sub_indices):
                                    final_scores[art_idx] = float(sub_similarities[arr_idx])

                        # 3. 매핑 데이터 만들기
                        article_emb_data = []
                        issue_mapping_data = []

                        for i, art in enumerate(cur_arts):
                            if art.id:
                                assigned_id = art_to_issue_map[i]
                                score = final_scores[i]  # 제대로 계산된 점수 할당!

                                article_emb_data.append((cur_embs[i].tolist(), str(art.id)))

                                # ROOT에 항상 저장 (100개 전부 ROOT로 조회 가능하도록)
                                issue_mapping_data.append((str(root_id), str(art.id), score))

                                # SUB에 배정된 기사면 SUB에도 추가 저장
                                if assigned_id != root_id:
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
                        "[6단계] [%s] 2차 클러스터링 + DB 저장 완료 — ROOT %d개 / SUB %d개 / 기사 매핑 %d건 (소요: %s)",
                        country_code, len(valid_issues_data), sub_total, total_article_count,
                        _fmt(time.perf_counter() - t)
                    )

                    # GNews 보강 후 최종 기사 수 기준으로 rank·레이블 재계산
                    topic_id_to_title = {
                        issue.topic_id: issue_final_titles[i]
                        for i, issue in enumerate(valid_issues_data)
                    }
                    for new_rank, sd in enumerate(
                        sorted(second_vis_data, key=lambda sd: len(sd["arts"]), reverse=True), start=1
                    ):
                        tid = sd["topic_id"]
                        label = f"Top {new_rank}: {topic_id_to_title[tid]} ({len(sd['arts'])}건)"
                        vis_topic_titles[tid] = label
                        sd["root_title"] = label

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

                    # 수동 라벨링 도구 생성
                    if label_enabled:
                        try:
                            from app.clustering.labeler import generate_labeling_tool
                            generate_labeling_tool(
                                articles=grouped_articles[country_code],
                                embeddings=embeddings_dict[country_code],
                                topics=cluster_output[country_code]["topics"],
                                topic_titles=vis_topic_titles,
                                country_name=COUNTRY_MAP.get(country_code, country_code.upper()),
                                run_id=run_id,
                                run_dir=vis_run_dir,
                                second_data=second_vis_data,
                            )
                        except Exception as e:
                            logger.warning("[labeler] 라벨링 도구 생성 실패 (무시하고 진행): %s", e)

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
        result, actual_run_id = asyncio.run(run_clustering_pipeline(min_article_count=50))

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
