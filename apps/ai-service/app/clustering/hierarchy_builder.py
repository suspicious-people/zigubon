"""
1차 클러스터 내 기사를 다시 BERTopic으로 클러스터링 (2차 클러스터링).
서비스 플로우의 "버블 줌인 → 세부 키워드" 기능에 해당.
MVP에서는 build_cluster_hierarchy()가 빈 dict를 반환한다.
1차 클러스터링 결과 확인 후 build_sub_clusters() 호출로 구현 예정.
"""
import logging

import numpy as np
from collections import Counter

from app.collection.models import ClusterResult

logger = logging.getLogger("ai_service")


def build_sub_clusters(
    texts: list[str],
    embeddings: np.ndarray,
    parent: ClusterResult,
) -> list[dict]:
    indices = parent.article_indices
    if len(indices) < 6:
        # 기사 6건 미만이면 세부 분류 의미 없음
        return []

    sub_texts = [texts[i] for i in indices]
    sub_embeddings = embeddings[indices]

    from bertopic import BERTopic
    from umap import UMAP
    from hdbscan import HDBSCAN

    sub_model = BERTopic(
        umap_model=UMAP(n_components=2, n_neighbors=5, random_state=42),
        hdbscan_model=HDBSCAN(min_cluster_size=2),
        language="multilingual",
        verbose=False,
    )
    sub_topics, _ = sub_model.fit_transform(sub_texts, sub_embeddings)
    topic_counts = Counter(t for t in sub_topics if t != -1)

    results = []
    for sub_topic_id, _ in topic_counts.most_common():
        topic_info = sub_model.get_topic(sub_topic_id) or []
        keywords = " ".join(w for w, _ in topic_info[:5]) or "unknown"
        local_indices = [j for j, t in enumerate(sub_topics) if t == sub_topic_id]
        global_indices = [indices[j] for j in local_indices]
        results.append({
            "parent_topic_id": parent.topic_id,
            "sub_topic_id":    sub_topic_id,
            "keywords":        keywords,
            "article_indices": global_indices,
        })

    return results


def build_cluster_hierarchy(cluster_output: dict[str, dict]) -> dict[str, list[dict]]:
    """MVP: 빈 dict 반환. 1차 확인 후 build_sub_clusters() 호출로 구현."""
    return {}
