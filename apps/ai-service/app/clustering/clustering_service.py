import logging
import os
import time
import numpy as np
import re
from app.db.postgres import get_connection
from psycopg2.extras import execute_values
from app.db.repos.article_repo import get_new_articles_for_incremental, save_article_embeddings_by_url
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
# 키: lowercase ISO2 country_code (lang 아님)
COUNTRY_NAME_BY_LANGUAGE = {
    "kr": "한국",
    "jp": "일본",
    "us": "미국",
    "sa": "사우디아라비아",
    "cn": "중국",
    "in": "인도",
    "br": "브라질",
    "au": "오스트레일리아",
    "ru": "러시아",
    "gb": "영국",
    "no": "노르웨이",
    "eg": "이집트",
    "ir": "이란",
}

# country_code → lang 매핑 (임계값·키워드 조회 등 언어 기반 로직에서 사용)
_COUNTRY_TO_LANG: dict[str, str] = {
    "kr": "ko", "jp": "ja", "us": "en", "sa": "ar",
    "cn": "zh", "in": "en", "br": "pt", "au": "en",
    "ru": "ru", "gb": "en", "no": "no", "eg": "ar", "ir": "fa",
}

# GNews가 지원하지 않는 국가 — 보강 수집 건너뜀
_GNEWS_UNSUPPORTED_COUNTRIES: frozenset[str] = frozenset({"ir"})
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


# lang 기준 기존 이슈 배정 임계값
_ASSIGN_THRESHOLDS = {"ko": 0.80, "ja": 0.80, "en": 0.70, "ar": 0.75,
                      "zh": 0.78, "pt": 0.75, "ru": 0.75, "no": 0.75}
_ASSIGN_THRESHOLD_DEFAULT = 0.75
_SUB_ASSIGN_THRESHOLD = 0.75

_RESOLUTION_KEYWORDS: dict[str, list[str]] = {
    "ko": ["타결", "합의", "해결", "철회", "종료", "마무리", "종결", "완료", "종식"],
    "ja": ["合意", "解決", "撤回", "終了", "決着", "和解"],
    "en": ["resolved", "settlement", "agreement", "ended", "concluded", "ceasefire", "deal reached"],
    "ar": ["اتفاق", "حل", "انتهى", "اتفاقية", "تسوية"],
    "zh": ["解决", "协议", "结束", "停火", "撤回", "完成", "达成协议"],
    "pt": ["resolvido", "acordo", "encerrado", "cessar-fogo", "concluído", "solução"],
    "ru": ["решено", "соглашение", "завершено", "прекращение огня", "урегулировано", "договор"],
    "no": ["løst", "avtale", "avsluttet", "våpenhvile", "ferdig", "enighet"],
    "fa": ["توافق", "حل", "پایان", "آتش‌بس", "تسویه", "خاتمه", "انحلال", "برطرف"],
}


def _has_resolution_keywords(articles: list, country_code: str) -> bool:
    lang = _COUNTRY_TO_LANG.get(country_code, country_code)
    keywords = _RESOLUTION_KEYWORDS.get(lang, [])
    for art in articles:
        title = (getattr(art, "title", "") or "").lower()
        if any(kw.lower() in title for kw in keywords):
            return True
    return False


def _assign_to_existing_issues(
    embeddings: np.ndarray,
    active_issues: list[dict],
    threshold: float,
) -> tuple[dict[str, list[int]], list[int]]:
    """새 기사 임베딩을 기존 활성 이슈 centroid와 비교해 배정.

    반환:
      assigned  — {issue_id: [embedding array index, ...]}
      unassigned — [embedding array index, ...]
    """
    if not active_issues or len(embeddings) == 0:
        return {}, list(range(len(embeddings)))

    issue_embs = np.stack([i["embedding"] for i in active_issues])
    sims = cosine_similarity(embeddings, issue_embs)  # (N_arts, N_issues)

    assigned: dict[str, list[int]] = {}
    unassigned: list[int] = []

    for art_idx in range(len(embeddings)):
        best_issue_idx = int(np.argmax(sims[art_idx]))
        best_sim = float(sims[art_idx, best_issue_idx])
        if best_sim >= threshold:
            issue_id = active_issues[best_issue_idx]["id"]
            assigned.setdefault(issue_id, []).append(art_idx)
        else:
            unassigned.append(art_idx)

    return assigned, unassigned


def build_sub_clusters(articles: list, embeddings: np.ndarray, max_clusters: int = 10):
    """
    ROOT 클러스터 내 SUB 클러스터링 — HAC average linkage, cosine distance.

    threshold=0.22 (cosine_sim ≥ 0.76): 관점이 뚜렷하게 달라야만 분리.
    70건 이상 대형 ROOT에서 한 SUB에 몰리는 현상 방지.
    """
    all_indices = list(range(len(articles)))

    if len(articles) < 4:
        return {0: all_indices} if articles else {}

    dist_matrix = cosine_distances(embeddings)
    clustering_model = AgglomerativeClustering(
        n_clusters=None, distance_threshold=0.22, metric='precomputed', linkage='average'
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

async def run_clustering_pipeline(min_article_count: int = 10, run_id: int | None = None):
    pipeline_start = time.perf_counter()
    logger.info("[pipeline] 증분 파이프라인 시작")
    COUNTRY_MAP = COUNTRY_NAME_BY_LANGUAGE
    # country_code(lowercase ISO2)를 그대로 upper()하면 DB의 countries.iso2와 일치
    COUNTRY_ISO_MAP = None  # 사용하지 않음 — country_code.upper()로 대체

    from app.core.config import settings
    vis_enabled   = settings.clustering_visualization_enabled
    label_enabled = settings.clustering_labeling_enabled

    gemini = GeminiClient()
    gnews_fetcher = GNewsFetcher(max_results=50)

    with get_connection() as conn:
        # [1단계] issue_articles에 없는 새 기사만 로드
        raw_data = get_new_articles_for_incremental(conn)
        if not raw_data or len(raw_data) < min_article_count:
            logger.info("[pipeline] 중단: 새 기사 부족 (%d건).", len(raw_data) if raw_data else 0)
            return None
        logger.info("[1단계] 새 기사 %d건 로드", len(raw_data))

        articles = [
            Article(
                id=d['id'], title=d['title'], content=d['content'], url=d['url'],
                category=d['category'], published_at=d['published_at'],
                collected_at=d['collected_at'], source_name=d.get('source_name', ''),
                country=COUNTRY_MAP.get(d['country_code'], "미지정"),
                country_code=d['country_code'],
                lang=d['lang'],
            ) for d in raw_data
        ]

        # DB 캐시에서 임베딩 로드 (이미 계산된 것 재사용)
        embedding_cache: dict[str, np.ndarray] = {}
        for d in raw_data:
            raw_emb = d.get('embedding')
            if raw_emb is None:
                continue
            try:
                emb = np.array(raw_emb, dtype=np.float32) if not isinstance(raw_emb, str) \
                    else np.array([float(x) for x in raw_emb.strip('[]').split(',')], dtype=np.float32)
                embedding_cache[str(d['id'])] = emb
            except Exception:
                pass

        preprocessed_articles = preprocess_articles(articles)
        grouped_articles = group_by_country(preprocessed_articles)

        # COLLECT_COUNTRY_<ISO2>=false 인 국가는 클러스터링도 건너뜀
        _enabled = {cc for cc, flag in [
            ("kr", settings.collect_country_kr),
            ("jp", settings.collect_country_jp),
            ("us", settings.collect_country_us),
            ("sa", settings.collect_country_sa),
            ("cn", settings.collect_country_cn),
            ("in", settings.collect_country_in),
            ("br", settings.collect_country_br),
            ("au", settings.collect_country_au),
            ("ru", settings.collect_country_ru),
            ("gb", settings.collect_country_gb),
            ("no", settings.collect_country_no),
            ("eg", settings.collect_country_eg),
            ("ir", settings.collect_country_ir),
        ] if flag}
        grouped_articles = {cc: arts for cc, arts in grouped_articles.items() if cc in _enabled}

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

        try:
            with conn.cursor() as cur:
                from app.db.repos.issue_repo import create_pipeline_run, get_active_root_issues, update_root_issue_after_increment, bulk_inactivate_stale_issues
                from datetime import datetime as _dt
                if run_id is None:
                    run_id = create_pipeline_run(cur)
                stale_count = bulk_inactivate_stale_issues(cur, days=7)
                if stale_count:
                    logger.info("[pipeline] 만료 이슈 %d건 → INACTIVE 처리", stale_count)
                run_folder = _dt.now().strftime(f"%Y%m%d_PL{run_id}_%H%M")
                vis_run_dir = run_folder if vis_enabled else None
                total_article_count = 0
                all_cluster_outputs: dict = {}

                for country_code, arts in grouped_articles.items():
                    country_start = time.perf_counter()
                    if len(arts) < 5:
                        continue

                    iso2_code = country_code.upper()
                    cur.execute("SELECT id FROM countries WHERE iso2 = %s", (iso2_code,))
                    res = cur.fetchone()
                    country_id = res[0] if res else None
                    country_display = COUNTRY_MAP.get(country_code, country_code.upper())

                    embs = embeddings_dict[country_code]
                    lang_for_threshold = _COUNTRY_TO_LANG.get(country_code, country_code)
                    assign_threshold = _ASSIGN_THRESHOLDS.get(lang_for_threshold, _ASSIGN_THRESHOLD_DEFAULT)

                    # 모니터링 데이터 수집
                    _monitor_updated: list[dict] = []
                    _monitor_new: list[dict] = []

                    # [3단계] 활성 이슈 로드 → 기사 배정
                    active_issues = get_active_root_issues(cur, country_id) if country_id else []
                    assigned_map, unassigned_indices = _assign_to_existing_issues(embs, active_issues, assign_threshold)
                    logger.info(
                        "[3단계] [%s] 기존 이슈 배정 %d건 / 신규 처리 %d건 (활성 이슈 %d개)",
                        country_code, len(arts) - len(unassigned_indices), len(unassigned_indices), len(active_issues),
                    )

                    # [4단계] 기존 이슈 업데이트 (centroid 가중 평균, article_count, last_detected_at)
                    from app.db.repos.issue_repo import (
                        get_sub_issues_for_root, update_sub_issue_after_increment,
                        save_top_issues_snapshot, refresh_top_issues_pipeline_run,
                        bulk_decay_active_issues, update_issue_status, get_issue_articles,
                    )
                    if country_id and active_issues:
                        bulk_decay_active_issues(cur, run_id, country_id)

                    incremental_clusters: list[dict] = []
                    for issue_id, art_local_indices in assigned_map.items():
                        existing = next(i for i in active_issues if i["id"] == issue_id)
                        new_arts = [arts[i] for i in art_local_indices]
                        new_embs = embs[art_local_indices]

                        old_count = existing["article_count"]
                        new_count = old_count + len(new_arts)
                        new_centroid = (existing["embedding"] * old_count + np.sum(new_embs, axis=0)) / new_count
                        hot_score = 0.37 * existing["hot_score"] + 0.63 * len(new_arts)

                        update_root_issue_after_increment(cur, issue_id, new_centroid, new_count, run_id, hot_score)

                        _is_resolved = False
                        if _has_resolution_keywords(new_arts, country_code):
                            if gemini.check_issue_resolved(existing["title"], [a.title for a in new_arts]):
                                update_issue_status(cur, issue_id, "RESOLVED")
                                _is_resolved = True
                                logger.info("[4단계] [%s] '%s' → RESOLVED", country_code, existing["title"][:30])

                        _monitor_updated.append({
                            "id": issue_id,
                            "title": existing["title"] or "—",
                            "old_hs": round(existing["hot_score"], 2),
                            "new_hs": round(hot_score, 2),
                            "new_arts_count": len(new_arts),
                            "total_count": new_count,
                            "resolved": _is_resolved,
                        })

                        centroid_2d = new_centroid.reshape(1, -1)
                        sims = cosine_similarity(new_embs, centroid_2d).flatten()
                        emb_data = [(new_embs[i].tolist(), str(art.id)) for i, art in enumerate(new_arts) if art.id]
                        if emb_data:
                            execute_values(cur, "UPDATE articles AS a SET embedding = v.emb::vector FROM (VALUES %s) AS v(emb, id) WHERE a.id = v.id::uuid", emb_data)

                        # 기존 SUB 중 가장 유사한 곳에 배정, threshold 미달이면 ROOT에 직접 배정
                        sub_issues = get_sub_issues_for_root(cur, issue_id)
                        art_mapping: list[tuple] = []
                        inc_sub_groups: dict[str, dict] = {}  # sub_id → {title, arts, embs}
                        if sub_issues:
                            sub_emb_matrix = np.stack([s["embedding"] for s in sub_issues])
                            sub_sims = cosine_similarity(new_embs, sub_emb_matrix)
                            for j, art in enumerate(new_arts):
                                if not art.id: continue
                                best_idx = int(np.argmax(sub_sims[j]))
                                best_sim = float(sub_sims[j, best_idx])
                                if best_sim >= _SUB_ASSIGN_THRESHOLD:
                                    target_sub = sub_issues[best_idx]
                                    art_mapping.append((target_sub["id"], str(art.id), best_sim, run_id))
                                    sc = target_sub["article_count"]
                                    target_sub["embedding"] = (target_sub["embedding"] * sc + new_embs[j]) / (sc + 1)
                                    target_sub["article_count"] = sc + 1
                                    update_sub_issue_after_increment(cur, target_sub["id"], target_sub["embedding"], target_sub["article_count"])
                                    sid = str(target_sub["id"])
                                    if sid not in inc_sub_groups:
                                        inc_sub_groups[sid] = {"title": target_sub["title"], "arts": [], "embs": []}
                                    inc_sub_groups[sid]["arts"].append(art)
                                    inc_sub_groups[sid]["embs"].append(new_embs[j])
                                else:
                                    art_mapping.append((issue_id, str(art.id), float(sims[j]), run_id))
                        else:
                            art_mapping = [(issue_id, str(art.id), float(sims[i]), run_id) for i, art in enumerate(new_arts) if art.id]
                        historical_arts = get_issue_articles(cur, issue_id) if label_enabled else []

                        if art_mapping:
                            execute_values(cur, "INSERT INTO issue_articles (issue_id, article_id, cluster_score, pipeline_run_id) VALUES %s ON CONFLICT DO NOTHING", art_mapping)
                            total_article_count += len(art_mapping)

                        inc_subs = [
                            {"title": v["title"], "arts": v["arts"], "embs": np.stack(v["embs"])}
                            for v in inc_sub_groups.values()
                        ]
                        incremental_clusters.append({
                            "title": existing["title"], "arts": new_arts, "embs": new_embs,
                            "first_detected_at": existing.get("first_detected_at"),
                            "hot_score": hot_score, "hot_score_total": new_count, "hot_score_new": len(new_arts),
                            "subs": inc_subs,
                            "historical_arts": historical_arts,
                        })

                        logger.info("[4단계] [%s] '%s' +%d건 → 합계 %d건", country_code, existing["title"][:20], len(new_arts), new_count)

                    # [5단계] 미배정 기사 → HAC → 신규 이슈 생성
                    unassigned_arts = [arts[i] for i in unassigned_indices]
                    unassigned_embs = embs[unassigned_indices] if unassigned_indices else np.zeros((0, 1024), dtype=np.float32)

                    if len(unassigned_arts) < 10:
                        logger.info("[5단계] [%s] 미배정 %d건 — 신규 이슈 생략 (10건 미달)", country_code, len(unassigned_arts))
                        if country_id:
                            save_top_issues_snapshot(cur, run_id, country_id)
                            refresh_top_issues_pipeline_run(cur, run_id, country_id)
                        conn.commit()
                        if incremental_clusters or active_issues:
                            country_display = COUNTRY_MAP.get(country_code, country_code.upper())
                            # incremental_clusters가 없으면 active_issues로 synthetic clusters 생성 (이전 상태 그대로 표시)
                            effective_inc = incremental_clusters if incremental_clusters else [
                                {
                                    "title": iss["title"] or "—",
                                    "arts": [],
                                    "embs": np.zeros((0, 1024), dtype=np.float32),
                                    "first_detected_at": iss.get("first_detected_at"),
                                    "hot_score": 0.37 * iss["hot_score"],
                                    "hot_score_total": iss["article_count"],
                                    "hot_score_new": 0,
                                    "subs": [],
                                }
                                for iss in active_issues
                            ]
                            if vis_enabled:
                                try:
                                    from app.clustering.visualizer import visualize_incremental_only
                                    visualize_incremental_only(incremental_clusters, country_display, run_id=run_id, run_dir=vis_run_dir, active_issues=active_issues)
                                except Exception as e:
                                    logger.warning("[visualizer] 실패: %s", e)
                            if label_enabled:
                                try:
                                    from app.clustering.labeler import generate_labeling_tool
                                    generate_labeling_tool(
                                        articles=[], embeddings=np.zeros((0, 1024), dtype=np.float32),
                                        topics=[], topic_titles={},
                                        country_name=country_display,
                                        run_id=run_id, run_dir=vis_run_dir,
                                        second_data=[], incremental_clusters=effective_inc,
                                    )
                                except Exception as e:
                                    logger.warning("[labeler] 실패: %s", e)
                        if country_id:
                            try:
                                from app.clustering.monitor import generate_monitor_html
                                _ab = [{k: v for k, v in i.items() if k != "embedding"} for i in active_issues]
                                generate_monitor_html(run_id=run_id, country_name=country_display, country_id=country_id, active_before=_ab, updated_issues=_monitor_updated, new_issues=_monitor_new, cur=cur)
                            except Exception as e:
                                logger.warning("[monitor] 실패: %s", e)
                        logger.info("[pipeline] [%s] 완료 (소요: %s)", country_code, _fmt(time.perf_counter() - country_start))
                        continue

                    t = time.perf_counter()
                    logger.info("[5단계] [%s] 미배정 %d건 → HAC", country_code, len(unassigned_arts))
                    cluster_output = build_issue_clusters({country_code: unassigned_arts}, {country_code: unassigned_embs})
                    logger.info("[5단계] [%s] HAC 완료 (소요: %s)", country_code, _fmt(time.perf_counter() - t))
                    all_cluster_outputs[country_code] = cluster_output.get(country_code, {})

                    data = cluster_output.get(country_code)
                    valid_issues_data = [i for i in data['results'] if i.article_count >= 3] if data else []
                    if not valid_issues_data:
                        if country_id:
                            save_top_issues_snapshot(cur, run_id, country_id)
                            refresh_top_issues_pipeline_run(cur, run_id, country_id)
                        conn.commit()
                        if incremental_clusters or active_issues:
                            country_display = COUNTRY_MAP.get(country_code, country_code.upper())
                            effective_inc = incremental_clusters if incremental_clusters else [
                                {
                                    "title": iss["title"] or "—",
                                    "arts": [],
                                    "embs": np.zeros((0, 1024), dtype=np.float32),
                                    "first_detected_at": iss.get("first_detected_at"),
                                    "hot_score": 0.37 * iss["hot_score"],
                                    "hot_score_total": iss["article_count"],
                                    "hot_score_new": 0,
                                    "subs": [],
                                }
                                for iss in active_issues
                            ]
                            if vis_enabled:
                                try:
                                    from app.clustering.visualizer import visualize_incremental_only
                                    visualize_incremental_only(incremental_clusters, country_display, run_id=run_id, run_dir=vis_run_dir, active_issues=active_issues)
                                except Exception as e:
                                    logger.warning("[visualizer] 실패: %s", e)
                            if label_enabled:
                                try:
                                    from app.clustering.labeler import generate_labeling_tool
                                    generate_labeling_tool(
                                        articles=[], embeddings=np.zeros((0, 1024), dtype=np.float32),
                                        topics=[], topic_titles={},
                                        country_name=country_display,
                                        run_id=run_id, run_dir=vis_run_dir,
                                        second_data=[], incremental_clusters=effective_inc,
                                    )
                                except Exception as e:
                                    logger.warning("[labeler] 실패: %s", e)
                        if country_id:
                            try:
                                from app.clustering.monitor import generate_monitor_html
                                _ab = [{k: v for k, v in i.items() if k != "embedding"} for i in active_issues]
                                generate_monitor_html(run_id=run_id, country_name=country_display, country_id=country_id, active_before=_ab, updated_issues=_monitor_updated, new_issues=_monitor_new, cur=cur)
                            except Exception as e:
                                logger.warning("[monitor] 실패: %s", e)
                        continue

                    # [6단계] Gemini 이름 생성
                    t = time.perf_counter()
                    logger.info("[6단계] [%s] 신규 이슈 이름 생성 (Gemini) — %d개", country_code, len(valid_issues_data))
                    batch_payload = [
                        {"country": COUNTRY_MAP.get(country_code, country_code), "titles": _top_titles_by_centroid(issue.article_indices, unassigned_arts, unassigned_embs, top_n=10)}
                        for issue in valid_issues_data
                    ]
                    summarized_titles = gemini.summarize_all_issues(batch_payload)

                    fallback_count = sum(1 for r in summarized_titles if not _has_korean(_normalize_generated_text(r.get("headline", "")))) if summarized_titles else len(batch_payload)
                    if fallback_count > len(batch_payload) // 2:
                        logger.warning("[6단계] [%s] Gemini 폴백 %d/%d — 3초 후 재시도", country_code, fallback_count, len(batch_payload))
                        time.sleep(3)
                        retry = gemini.summarize_all_issues(batch_payload)
                        if retry:
                            retry_fb = sum(1 for r in retry if not _has_korean(_normalize_generated_text(r.get("headline", ""))))
                            if retry_fb < fallback_count:
                                summarized_titles = retry
                                logger.info("[6단계] [%s] 재시도 성공 — 폴백 %d → %d", country_code, fallback_count, retry_fb)
                    logger.info("[6단계] [%s] 이름 생성 완료 (소요: %s)", country_code, _fmt(time.perf_counter() - t))

                    # [7단계] GNews 보강
                    t = time.perf_counter()
                    fetch_tasks = []
                    issue_final_titles = []
                    used_issue_titles: set[str] = set()

                    for idx, issue_data in enumerate(valid_issues_data):
                        res_item = summarized_titles[idx] if summarized_titles and idx < len(summarized_titles) else {}
                        issue_articles = [unassigned_arts[i] for i in issue_data.article_indices]
                        title = _resolve_issue_title(res_item, country_code, issue_articles, used_issue_titles)
                        issue_final_titles.append(title)
                        used_issue_titles.add(title)
                        search_keyword = _resolve_search_query(res_item, issue_articles, title)
                        fetch_tasks.append(
                            gnews_fetcher.fetch_by_keywords(keywords=[search_keyword], lang=_COUNTRY_TO_LANG.get(country_code, country_code), country=iso2_code)
                            if issue_data.article_count < 25 and country_code not in _GNEWS_UNSUPPORTED_COUNTRIES else None
                        )

                    extra_raw_list = []
                    for task in fetch_tasks:
                        if task is None:
                            extra_raw_list.append([])
                        else:
                            extra_raw_list.append(await task)
                            await asyncio.sleep(1)
                    logger.info("[7단계] [%s] GNews 보강 +%d건 (소요: %s)", country_code, sum(len(r) for r in extra_raw_list), _fmt(time.perf_counter() - t))

                    # 덴드로그램
                    hac_meta = cluster_output[country_code].get("hac_meta")
                    if hac_meta is not None:
                        try:
                            from app.clustering.visualizer import save_hac_dendrogram, _REPORTS_BASE
                            root_names_for_vis = {issue_data.topic_id: issue_final_titles[i] for i, issue_data in enumerate(valid_issues_data)}
                            save_hac_dendrogram(hac_meta=hac_meta, root_names=root_names_for_vis, country_name=COUNTRY_MAP.get(country_code, country_code.upper()), run_dir=os.path.join(_REPORTS_BASE, run_folder))
                        except Exception as _e:
                            logger.warning("[hac-vis] 덴드로그램 실패: %s", _e)

                    vis_topic_titles = {issue_data.topic_id: issue_final_titles[idx] for idx, issue_data in enumerate(valid_issues_data)}
                    vis_topic_keywords = {issue_data.topic_id: issue_data.keywords for issue_data in valid_issues_data}
                    second_vis_data: list[dict] = []
                    sub_total = 0

                    # [8단계] 2차 클러스터링 + DB 저장 (신규 이슈)
                    t = time.perf_counter()
                    logger.info("[8단계] [%s] 신규 이슈 DB 저장 시작", country_code)

                    for idx, (issue_data, extra_raw) in enumerate(zip(valid_issues_data, extra_raw_list)):
                        final_title = issue_final_titles[idx]
                        cur_arts = [unassigned_arts[i] for i in issue_data.article_indices]
                        cur_embs = unassigned_embs[issue_data.article_indices]

                        # GNews 보강 필터링 + DB 저장
                        if extra_raw:
                            pre_extra = preprocess_articles(extra_raw)
                            if pre_extra:
                                extra_embs = embed_documents([a.clean_text for a in pre_extra])
                                root_centroid = np.mean(cur_embs, axis=0).reshape(1, -1)
                                valid_idx = np.where(cosine_similarity(extra_embs, root_centroid).flatten() >= 0.75)[0]
                                if len(valid_idx) > 0:
                                    filtered_arts = [pre_extra[i] for i in valid_idx]
                                    filtered_embs = extra_embs[valid_idx]
                                    try:
                                        from app.db.repos.article_repo import save_extra_articles_to_db
                                        new_ids = save_extra_articles_to_db(cur, filtered_arts, country_id, cur_arts[0].category if cur_arts else "미분류")
                                        for art, nid in zip(filtered_arts, new_ids):
                                            art.id = nid
                                        logger.info("    -> 보강 %d건 저장", len(new_ids))
                                    except Exception as e:
                                        logger.error("    -> 보강 저장 에러: %s", e)
                                    cur_arts += filtered_arts
                                    cur_embs = np.vstack([cur_embs, filtered_embs])
                                else:
                                    logger.warning("    -> 보강 기사 연관성 낮아 전체 제외")

                        # SUB 클러스터링
                        sub_texts = [f"{a.title} {a.content}".strip() for a in cur_arts]
                        sub_content_embs = embed_documents(sub_texts)
                        sub_clusters = build_sub_clusters(cur_arts, sub_content_embs)
                        sub_total += len(sub_clusters)

                        # ROOT INSERT (first_detected_at, last_detected_at 포함)
                        cur.execute(
                            "INSERT INTO issues (issue_type, title_ko, representative_country_id, pipeline_run_id, hot_score, article_count, embedding, first_detected_at, last_detected_at) VALUES (%s, %s, %s, %s, %s, %s, %s, NOW(), NOW()) RETURNING id",
                            ('ROOT', final_title, country_id, run_id,
                             float(len(cur_arts)),
                             len(cur_arts), np.mean(cur_embs, axis=0).tolist())
                        )
                        root_id = cur.fetchone()[0]
                        _monitor_new.append({
                            "id": str(root_id),
                            "title": final_title,
                            "hs": float(len(cur_arts)),
                            "article_count": len(cur_arts),
                        })

                        art_to_issue_map = {i: root_id for i in range(len(cur_arts))}
                        sub_topic_titles_vis: dict[int, str] = {}

                        if sub_clusters:
                            sub_payload = [{"country": COUNTRY_MAP.get(country_code, country_code), "titles": _top_titles_by_centroid(indices, cur_arts, sub_content_embs, top_n=5)} for _, indices in sub_clusters.items()]
                            sub_titles_res = gemini.summarize_all_issues(sub_payload, root_title=final_title)
                            for s_idx, (sub_label, sub_indices) in enumerate(sub_clusters.items()):
                                raw_sub = sub_titles_res[s_idx] if sub_titles_res and s_idx < len(sub_titles_res) else {}
                                sub_t = _resolve_generated_headline(raw_sub.get('headline')) or f"{final_title} 세부 이슈 {s_idx + 1}"
                                sub_topic_titles_vis[sub_label] = f"서브 {s_idx + 1}: {sub_t} ({len(sub_indices)}건)"
                                cur.execute(
                                    "INSERT INTO issues (issue_type, title_ko, parent_id, representative_country_id, pipeline_run_id, article_count, embedding, first_detected_at, last_detected_at) VALUES (%s, %s, %s, %s, %s, %s, %s, NOW(), NOW()) RETURNING id",
                                    ('SUB', sub_t, root_id, country_id, run_id, len(sub_indices), np.mean(sub_content_embs[sub_indices], axis=0).tolist())
                                )
                                sub_id = cur.fetchone()[0]
                                for art_idx in sub_indices:
                                    art_to_issue_map[art_idx] = sub_id

                        # 점수 계산
                        root_sims = cosine_similarity(cur_embs, np.mean(cur_embs, axis=0).reshape(1, -1)).flatten()
                        final_scores = {i: float(root_sims[i]) for i in range(len(cur_arts))}
                        if sub_clusters:
                            for sub_label, sub_indices in sub_clusters.items():
                                sub_slice = sub_content_embs[sub_indices]
                                sub_sims = cosine_similarity(sub_slice, np.mean(sub_slice, axis=0).reshape(1, -1)).flatten()
                                for arr_idx, art_idx in enumerate(sub_indices):
                                    final_scores[art_idx] = float(sub_sims[arr_idx])

                        article_emb_data = []
                        issue_mapping_data = []
                        for i, art in enumerate(cur_arts):
                            if art.id:
                                assigned_id = art_to_issue_map[i]
                                article_emb_data.append((cur_embs[i].tolist(), str(art.id)))
                                issue_mapping_data.append((str(root_id), str(art.id), final_scores[i], run_id))
                                if assigned_id != root_id:
                                    issue_mapping_data.append((str(assigned_id), str(art.id), final_scores[i], run_id))

                        if article_emb_data:
                            execute_values(cur, "UPDATE articles AS a SET embedding = v.emb::vector FROM (VALUES %s) AS v(emb, id) WHERE a.id = v.id::uuid", article_emb_data)
                        if issue_mapping_data:
                            execute_values(cur, "INSERT INTO issue_articles (issue_id, article_id, cluster_score, pipeline_run_id) VALUES %s ON CONFLICT (issue_id, article_id) DO NOTHING", issue_mapping_data)
                            total_article_count += len(issue_mapping_data)

                        sub_topics_arr = [-1] * len(cur_arts)
                        for sub_label, sub_indices in sub_clusters.items():
                            for art_idx in sub_indices:
                                sub_topics_arr[art_idx] = sub_label
                        second_vis_data.append({
                            "root_title": f"Top {idx + 1}: {final_title}",
                            "arts": list(cur_arts), "embs": cur_embs.copy(),
                            "sub_topics": sub_topics_arr, "sub_topic_titles": sub_topic_titles_vis,
                            "topic_id": issue_data.topic_id, "original_count": len(issue_data.article_indices),
                            "hot_score": float(len(cur_arts)),
                            "hot_score_total": len(cur_arts),
                            "hot_score_new": len(cur_arts),
                        })

                    logger.info("[8단계] [%s] ROOT %d개 / SUB %d개 저장 완료 (소요: %s)", country_code, len(valid_issues_data), sub_total, _fmt(time.perf_counter() - t))
                    if country_id:
                        save_top_issues_snapshot(cur, run_id, country_id)
                        refresh_top_issues_pipeline_run(cur, run_id, country_id)
                    conn.commit()

                    if country_id:
                        try:
                            from app.clustering.monitor import generate_monitor_html
                            _ab = [{k: v for k, v in i.items() if k != "embedding"} for i in active_issues]
                            generate_monitor_html(run_id=run_id, country_name=country_display, country_id=country_id, active_before=_ab, updated_issues=_monitor_updated, new_issues=_monitor_new, cur=cur)
                        except Exception as e:
                            logger.warning("[monitor] 실패: %s", e)

                    # 시각화 (신규 이슈만)
                    if vis_enabled and second_vis_data:
                        try:
                            from app.clustering.visualizer import visualize_full_analysis
                            visualize_full_analysis(articles=unassigned_arts, embeddings=unassigned_embs, first_topics=cluster_output[country_code]["topics"], first_topic_titles=vis_topic_titles, first_topic_keywords=vis_topic_keywords, second_data=second_vis_data, country_name=COUNTRY_MAP.get(country_code, country_code.upper()), run_id=run_id, run_dir=vis_run_dir)
                        except Exception as e:
                            logger.warning("[visualizer] 실패: %s", e)

                    if label_enabled and (second_vis_data or incremental_clusters):
                        try:
                            from app.clustering.labeler import generate_labeling_tool
                            generate_labeling_tool(articles=unassigned_arts, embeddings=unassigned_embs, topics=cluster_output[country_code]["topics"], topic_titles=vis_topic_titles, country_name=COUNTRY_MAP.get(country_code, country_code.upper()), run_id=run_id, run_dir=vis_run_dir, second_data=second_vis_data, incremental_clusters=incremental_clusters)
                        except Exception as e:
                            logger.warning("[labeler] 실패: %s", e)

                    logger.info("[pipeline] [%s] 완료 (소요: %s)", country_code, _fmt(time.perf_counter() - country_start))

        except Exception as e:
            conn.rollback()
            logger.error("실패: %s", e)
            raise e

    logger.info("[pipeline] 전체 완료 (총 소요: %s)", _fmt(time.perf_counter() - pipeline_start))
    return all_cluster_outputs, run_id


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
