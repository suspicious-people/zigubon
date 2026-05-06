import logging
import time
import numpy as np
import re
from psycopg2.extras import execute_values
from app.db.postgres import get_connection
from app.db.repos.article_repo import get_raw_articles_for_clustering
from app.collection.preprocess import preprocess_articles, group_by_country
from app.clustering.embedder import embed_documents
from app.clustering.cluster_builder import build_issue_clusters
from app.collection.models import Article
from app.core.llm.gemini_client import GeminiClient

logger = logging.getLogger("ai_service")


def run_clustering_pipeline(min_article_count: int = 50, limit: int = 2000):
    logger.info("[pipeline] 1~2단계 통합 파이프라인 시작 (배칭 모드)")
    COUNTRY_MAP = {"ko": "한국", "ja": "일본", "en": "미국", "ar": "아랍"}
    COUNTRY_ISO_MAP = {"ko": "KR", "ja": "JP", "en": "US", "ar": "SA"}

    gemini = GeminiClient()

    with get_connection() as conn:
        raw_data = get_raw_articles_for_clustering(conn, limit=limit)
        if not raw_data or len(raw_data) < min_article_count:
            logger.info(f"[pipeline] 중단: 기사 수 부족.")
            return None

        articles = [
            Article(
                id=d['id'], title=d['title'], content=d['content'], url=d['url'],
                category=d['category'], published_at=d['published_at'],
                collected_at=d['collected_at'], source_name="",
                country=COUNTRY_MAP.get(d['lang'], "미지정"),
                country_code=d['lang'], lang=d['lang']
            ) for d in raw_data
        ]

        preprocessed_articles = preprocess_articles(articles)
        grouped_articles = group_by_country(preprocessed_articles)

        embeddings_dict = {}
        for country_code, country_articles in grouped_articles.items():
            embeddings_dict[country_code] = embed_documents([a.clean_text for a in country_articles])

        cluster_output = build_issue_clusters(grouped_articles, embeddings_dict)

        try:
            with conn.cursor() as cur:
                from app.db.repos.issue_repo import create_pipeline_run, update_pipeline_status
                run_id = create_pipeline_run(cur)

                total_processed_articles = 0
                article_update_data = []

                for country_code, data in cluster_output.items():
                    if len(grouped_articles[country_code]) < 10:
                        continue

                    iso2_code = COUNTRY_ISO_MAP.get(country_code, country_code.upper())
                    cur.execute("SELECT id FROM countries WHERE iso2 = %s", (iso2_code,))
                    res = cur.fetchone()
                    country_id = res[0] if res else None

                    total_count_in_country = len(grouped_articles[country_code])

                    batch_payload = []
                    valid_issues_data = []

                    for issue_data in data['results']:
                        if issue_data.article_count < 3:
                            continue

                        issue_articles = [grouped_articles[country_code][idx] for idx in issue_data.article_indices]
                        titles = [re.sub(r'[\r\n\t]+', ' ', a.title).strip() for a in issue_articles[:10]]

                        batch_payload.append({"country": country_code, "titles": titles})
                        valid_issues_data.append(issue_data)

                    if not batch_payload:
                        continue

                    # --- [Gemini 호출 및 503 대응 재시도] ---
                    logger.info(f"[{country_code}] {len(batch_payload)}개 이슈 요약 요청 시작...")
                    summarized_results = []
                    for retry_count in range(2):  # 최대 2회 시도
                        summarized_results = gemini.summarize_all_issues(batch_payload)
                        if summarized_results: break
                        logger.warning(f"[{country_code}] 요약 결과 없음, {retry_count + 1}회 재시도 중...")
                        time.sleep(2)

                    # --- [동적 매핑 로직] ---
                    for idx, issue_data in enumerate(valid_issues_data):
                        final_title = "이슈 분석 중"

                        if summarized_results:
                            for res in summarized_results:
                                # 1. 인덱스 찾기: 키 이름에 '번호', 'number', 'index', 'idx' 포함된 값 대조
                                res_idx = None
                                for k, v in res.items():
                                    if any(word in k.lower() for word in ["issue", "번호", "index", "idx"]):
                                        res_idx = v
                                        break

                                # 2. 인덱스 매칭 시 내용 추출
                                if res_idx is not None and str(res_idx) == str(idx):
                                    # 'issue/번호' 키를 제외한 나머지 키 중 요약 텍스트('headline', '요약' 등) 추출
                                    content_keys = [k for k in res.keys() if not any(
                                        word in k.lower() for word in ["issue", "번호", "index", "idx"])]

                                    if content_keys:
                                        raw_val = res[content_keys[0]]
                                        final_title = str(raw_val[0]) if isinstance(raw_val, list) and raw_val else str(
                                            raw_val)
                                        final_title = final_title.strip().strip('"').strip("'").strip(',').strip()
                                    break

                        if final_title == "이슈 분석 중" or not final_title:
                            # 매핑 실패 시의 백업: 리스트 순서라도 믿고 가져옴 (안전장치)
                            if idx < len(summarized_results):
                                fallback_res = summarized_results[idx]
                                # 인덱스 키가 아닌 다른 키의 값을 가져옴
                                fallback_keys = [k for k in fallback_res.keys() if
                                                 not any(word in k.lower() for word in ["issue", "번호", "index", "idx"])]
                                if fallback_keys:
                                    final_title = str(fallback_res[fallback_keys[0]]).strip()

                        # (D) 이슈 저장
                        issue_articles = [grouped_articles[country_code][idx] for idx in issue_data.article_indices]

                        cur.execute(
                            """
                            INSERT INTO issues (issue_type, title_ko, representative_country_id, pipeline_run_id,
                                                hot_score, article_count, embedding)
                            VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING id
                            """,
                            ('ROOT', final_title, country_id, run_id,
                             (issue_data.article_count / total_count_in_country) * 100,
                             issue_data.article_count,np.mean(embeddings_dict[country_code][issue_data.article_indices], axis=0).tolist())
                        )
                        issue_id = cur.fetchone()[0]

                        country_mapping_data = []
                        for i, article_obj in enumerate(issue_articles):
                            # 1. 국가 매핑 데이터 준비
                            country_mapping_data.append((str(article_obj.id), country_id, 'PRIMARY', 1.0))

                            # 2. 기사 업데이트 데이터 준비 (버그 수정: issue_obj_idx -> 실제 인덱스)
                            actual_emb_idx = issue_data.article_indices[i]
                            article_update_data.append((
                                str(issue_id),
                                'CLUSTERED',
                                embeddings_dict[country_code][actual_emb_idx].tolist(),
                                1.0,
                                str(article_obj.id)
                            ))

                if article_update_data:
                    update_query = """
                                   UPDATE articles AS a \
                                   SET issue_id = v.issue_id::uuid, processing_status = v.status, 
                        embedding = v.emb::vector, cluster_score = v.score::numeric
                                   FROM (VALUES %s) AS v(issue_id, status, emb, score, id) \
                                   WHERE a.id = v.id::uuid \
                                   """
                    execute_values(cur, update_query, article_update_data)
                    total_processed_articles = len(article_update_data)

                update_pipeline_status(cur, run_id, total_processed_articles)
                conn.commit()
                logger.info(f"[pipeline] 배칭 요약 및 DB 저장 완료: {total_processed_articles}건")

        except Exception as e:
            conn.rollback()
            logger.error(f"[pipeline] 처리 실패: {e}")
            raise e

    return cluster_output


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    logger.info("=== 🚀 1단계 클러스터링 파이프라인 테스트 시작 ===")

    try:
        result = run_clustering_pipeline(limit=2000, min_article_count=50)

        if result:
            logger.info("=== ✅ 테스트 성공! 국가별 결과 요약 ===")
            for country, data in result.items():
                logger.info(f"📍 국가: {country} | 이슈 개수: {len(data['results'])}개")
        else:
            logger.warning("⚠️ 처리된 데이터가 없습니다.")

    except Exception as e:
        logger.error(f"❌ 테스트 중 에러 발생: {e}", exc_info=True)