import logging
import numpy as np
from app.db.postgres import get_connection
from app.db.repos.article_repo import get_raw_articles_for_clustering
from app.collection.preprocess import preprocess_articles, group_by_country
from app.clustering.embedder import embed_documents
from app.clustering.cluster_builder import build_issue_clusters
from app.collection.models import Article
from psycopg2.extras import execute_values

logger = logging.getLogger("ai_service")


def run_clustering_pipeline(min_article_count: int = 50, limit: int = 2000):
    logger.info("[pipeline] 1차 클러스터링 파이프라인 시작")
    COUNTRY_MAP = {"ko": "한국", "ja": "일본", "en": "미국", "ar": "아랍"}
    COUNTRY_ISO_MAP = {"ko": "KR", "ja": "JP", "en": "US", "ar": "SA"}

    with get_connection() as conn:
        raw_data = get_raw_articles_for_clustering(conn, limit=limit)
        article_count = len(raw_data) if raw_data else 0
        if article_count < min_article_count:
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
            country_texts = [a.clean_text for a in country_articles]
            embeddings_dict[country_code] = embed_documents(country_texts)

        cluster_output = build_issue_clusters(grouped_articles, embeddings_dict)

        try:
            with conn.cursor() as cur:
                from app.db.repos.issue_repo import create_pipeline_run, update_pipeline_status
                run_id = create_pipeline_run(cur)

                total_processed = 0
                article_update_data = []  # Batch Update를 위한 데이터 리스트

                for country_code, data in cluster_output.items():
                    iso2_code = COUNTRY_ISO_MAP.get(country_code, country_code.upper())
                    cur.execute("SELECT id FROM countries WHERE iso2 = %s", (iso2_code,))
                    res = cur.fetchone()
                    country_id = res[0] if res else None

                    total_count_in_country = len(grouped_articles[country_code])

                    for issue_data in data['results']:
                        calculated_hot_score = (issue_data.article_count / total_count_in_country) * 100
                        cluster_embeddings = embeddings_dict[country_code][issue_data.article_indices]
                        representative_embedding = np.mean(cluster_embeddings, axis=0).tolist()

                        # 1. 이슈 저장 (하나씩 저장하여 issue_id 확보)
                        cur.execute(
                            """
                            INSERT INTO issues (issue_type, title_ko, representative_country_id,
                                                article_count, hot_score, embedding, pipeline_run_id,
                                                first_detected_at, last_detected_at)
                            VALUES ('ROOT', %s, %s, %s, %s, %s, %s, NOW(), NOW()) RETURNING id
                            """,
                            (" ".join(issue_data.keywords.split()[:5]), country_id,
                             issue_data.article_count, round(calculated_hot_score, 4),
                             representative_embedding, run_id)
                        )
                        issue_id = cur.fetchone()[0]

                        # 2. 업데이트할 기사 데이터 수집
                        for local_idx in issue_data.article_indices:
                            article_obj = grouped_articles[country_code][local_idx]
                            article_vector = embeddings_dict[country_code][local_idx].tolist()

                            # (issue_id, processing_status, embedding, cluster_score, article_id)
                            article_update_data.append((
                                str(issue_id),
                                'CLUSTERED',
                                article_vector,
                                1.0,
                                str(article_obj.id)
                            ))

                # 3. 대량 업데이트 실행 (Batch Update)
                if article_update_data:
                    # %s::uuid 등 타입 캐스팅을 명시하여 execute_values를 실행합니다.
                    update_query = """
                                   UPDATE articles AS a \
                                   SET issue_id = v.issue_id::uuid,
                            processing_status = v.status,
                            embedding = v.emb::vector,
                            cluster_score = v.score::numeric
                                   FROM (VALUES %s) AS v(issue_id, status, emb, score, id)
                                   WHERE a.id = v.id::uuid \
                                   """
                    execute_values(cur, update_query, article_update_data)
                    total_processed = len(article_update_data)

                update_pipeline_status(cur, run_id, total_processed)
                conn.commit()
                logger.info(f"[pipeline] DB Batch 저장 완료: {total_processed}건")

        except Exception as e:
            conn.rollback()
            logger.error(f"[pipeline] 저장 실패: {e}")
            raise e

        return cluster_output


if __name__ == "__main__":
    # PYTHONPATH=. 환경변수 설정 후 실행하세요!
    import sys
    from app.core.config import settings

    # 로그 레벨을 DEBUG로 올려서 상세히 보겠습니다.
    logging.basicConfig(level=logging.INFO)

    logger.info("=== 🚀 1단계 클러스터링 파이프라인 테스트 시작 ===")

    try:
        # 실제 로직 실행
        result = run_clustering_pipeline(limit=2000, min_article_count=50)

        if result:
            logger.info("=== ✅ 테스트 성공! 국가별 결과 요약 ===")
            for country, data in result.items():
                logger.info(f"📍 국가: {country} | 이슈 개수: {len(data['results'])}개")
        else:
            logger.warning("⚠️ 처리된 데이터가 없습니다. DB의 'RAW' 상태 기사를 확인하세요.")

    except Exception as e:
        logger.error(f"❌ 테스트 중 에러 발생: {e}", exc_info=True)