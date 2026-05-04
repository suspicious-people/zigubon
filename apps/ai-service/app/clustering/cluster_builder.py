"""
BERTopic으로 1차 클러스터링 수행.
나라별로 따로 돌린다 — 다국어 데이터는 언어별 분리가 BERTopic 공식 권고사항.
군집 크기(기사 수)가 클수록 핫한 이슈 → Top 10 추출.
"""
import logging
import pandas as pd
from collections import Counter
from sklearn.feature_extraction.text import CountVectorizer
import numpy as np
from bertopic import BERTopic
from hdbscan import HDBSCAN
from umap import UMAP

from app.collection.models import Article, ClusterResult

logger = logging.getLogger("ai_service")

# 언어별 통합 불용어
STOPS_DICT = {
    "ko": ["있다", "합니다", "기자", "서울", "뉴스", "따르면", "대해", "위해", "것으로", "라고", "이번", "지난"],
    "en": "english", # sklearn 내장 영어 불용어 사용
    "ja": ["です", "ます", "した", "から", "また", "写真", "次へ", "前へ", "記事", "配信", "日本"],
    "ar": ["في", "من", "على", "إلى", "أن", "كان", "عن", "مع", "هذا", "التي", "بعد", "كل"]
}

def _run_bertopic(
    texts: list[str],
    embeddings: np.ndarray,
    country_name: str,
    lang_code: str,
    min_cluster_size: int = 3,
    top_n: int = 10,
) -> tuple[BERTopic, list[int], list[ClusterResult]]:

    stop_words = STOPS_DICT.get(lang_code, None)
    vectorizer_model = CountVectorizer(stop_words=stop_words)

    umap_model = UMAP(n_components=5, n_neighbors=15, min_dist=0.0, metric="cosine", random_state=42)
    hdbscan_model = HDBSCAN(min_cluster_size=min_cluster_size, metric="euclidean", cluster_selection_method="eom",
                            prediction_data=True)

    topic_model = BERTopic(
        umap_model=umap_model,
        hdbscan_model=hdbscan_model,
        vectorizer_model=vectorizer_model,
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


def build_issue_clusters(articles_by_country: dict[str, list[Article]]) -> dict[str, dict]:
    from app.clustering.embedder import embed_documents
    output: dict[str, dict] = {}
    final_summary = {}

    for country_code, articles in articles_by_country.items():
        if not articles: continue

        country_name = articles[0].country
        texts = [a.clean_text for a in articles]

        # 기사 수에 따른 유연한 min_size 결정
        min_size = 5 if len(texts) >= 300 else (3 if len(texts) >= 150 else 2)

        logger.info(f"[cluster] {country_name}({country_code}) 분석 시작: {len(texts)}건")
        embeddings = embed_documents(texts)

        # 분석 실행 (언어 코드 전달)
        model, topics, results = _run_bertopic(texts, embeddings, country_name, country_code, min_size)
        output[country_code] = {"model": model, "topics": topics, "results": results}

        # 출력 확인용 데이터 정리
        final_summary[country_name] = [f"{r.rank}위: {r.keywords} ({r.article_count}건)" for r in results]

    print("\n" + "=" * 50)
    print("🚀 국가별 핫 이슈 분석 결과 (Top 10)")
    print("=" * 50)

    max_len = max(len(v) for v in final_summary.values()) if final_summary else 0
    for k in final_summary: 
        final_summary[k] += ["-"] * (max_len - len(final_summary[k]))

    summary_df = pd.DataFrame(final_summary)
    print(summary_df.to_string(index=False))
    print("=" * 50 + "\n")

    return output