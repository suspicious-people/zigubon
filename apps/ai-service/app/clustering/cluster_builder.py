"""
BERTopic으로 1차 클러스터링 수행.
나라별로 따로 돌린다 — 다국어 데이터는 언어별 분리가 BERTopic 공식 권고사항.
군집 크기(기사 수)가 클수록 핫한 이슈 → Top 10 추출.
"""
import logging
from collections import Counter

import numpy as np
from bertopic import BERTopic
from hdbscan import HDBSCAN
from umap import UMAP

from app.collection.models import Article, ClusterResult

logger = logging.getLogger("ai_service")


def _run_bertopic(
    texts: list[str],
    embeddings: np.ndarray,
    country_name: str,
    min_cluster_size: int = 3,
    top_n: int = 10,
) -> tuple[BERTopic, list[int], list[ClusterResult]]:
    umap_model = UMAP(
        n_components=5,    # 384차원 → 5차원으로 압축, 클러스터링 효율화
        n_neighbors=15,
        min_dist=0.0,
        metric="cosine",
        random_state=42,   # 재현성을 위한 시드
    )
    hdbscan_model = HDBSCAN(
        min_cluster_size=min_cluster_size,
        metric="euclidean",
        cluster_selection_method="eom",
        prediction_data=True,
    )
    topic_model = BERTopic(
        umap_model=umap_model,
        hdbscan_model=hdbscan_model,
        language="multilingual",
        calculate_probabilities=False,
        verbose=False,
    )

    topics, _ = topic_model.fit_transform(texts, embeddings)

    # -1은 어느 클러스터에도 속하지 않는 노이즈 기사 → 제외
    topic_counts = Counter(t for t in topics if t != -1)
    top_topics = topic_counts.most_common(top_n)

    results: list[ClusterResult] = []
    for rank, (topic_id, count) in enumerate(top_topics, start=1):
        topic_info = topic_model.get_topic(topic_id) or []
        keywords = " ".join(word for word, _ in topic_info[:5]) or "unknown"
        indices = [i for i, t in enumerate(topics) if t == topic_id]
        results.append(ClusterResult(
            topic_id=topic_id,
            rank=rank,
            article_count=count,
            keywords=keywords,
            article_indices=indices,
        ))

    logger.info("[cluster] %s Top %d 이슈", country_name, len(results))
    for r in results:
        logger.info("  %d위 (%d건): %s", r.rank, r.article_count, r.keywords)

    return topic_model, topics, results


def build_issue_clusters(
    articles_by_country: dict[str, list[Article]],
) -> dict[str, dict]:
    from app.clustering.embedder import embed_documents

    output: dict[str, dict] = {}

    for country_code, articles in articles_by_country.items():
        if not articles:
            continue

        country_name = articles[0].country
        texts = [a.clean_text for a in articles]

        # 기사 수가 적을수록 min_cluster_size를 낮춰야 클러스터가 나온다
        # 아랍은 GNews 무료 플랜 100건 한도라 작게 잡음
        if len(texts) < 150:
            min_size = 2
        elif len(texts) < 300:
            min_size = 3
        else:
            min_size = 5

        logger.info("[cluster] %s (%s) 시작: %d건", country_name, country_code, len(texts))
        embeddings = embed_documents(texts)
        model, topics, results = _run_bertopic(texts, embeddings, country_name, min_size)
        output[country_code] = {"model": model, "topics": topics, "results": results}

    return output
