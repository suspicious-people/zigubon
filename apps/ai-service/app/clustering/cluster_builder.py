"""
BERTopic으로 1차 클러스터링 수행.
나라별로 따로 돌린다 — 다국어 데이터는 언어별 분리가 BERTopic 공식 권고사항.
군집 크기(기사 수)가 클수록 핫한 이슈 → Top 10 추출.
"""
import logging
import pandas as pd
from collections import Counter
from sklearn.feature_extraction.text import CountVectorizer
from sklearn.metrics import silhouette_score
from sklearn.metrics.pairwise import cosine_similarity
import numpy as np
from bertopic import BERTopic
from hdbscan import HDBSCAN
from umap import UMAP

from app.collection.models import Article, ClusterResult

logger = logging.getLogger("ai_service")

# 언어별 통합 불용어
STOPS_DICT = {
    "ko": [
        # 동사·형용사 어미 (기본형 + 활용형)
        "있다", "없다", "했다", "한다", "된다", "이다", "아니다",
        "있는", "없는", "하는", "되는", "있어", "없어", "해서", "되어",
        "했으며", "했고", "하며", "하고", "했는데", "한다고", "한다며",
        "있다고", "있다며", "있다는", "없다고", "됐다", "됩니다",
        "됐고", "됐으며", "됐는데", "한다는", "된다고", "된다며",
        # 조사·어미 패턴
        "라고", "이라고", "라며", "이라며", "이라는", "라는",
        "것으로", "것이", "것을", "것은", "것도", "것과", "것이다",
        "이날", "이에", "이를", "이와", "이후", "이전",
        "대한", "위한", "통해", "에서", "에게", "으로", "부터", "까지",
        # 명사+조사 패턴
        "후보가", "후보는", "후보를", "후보의", "후보에",
        "대표가", "대표는", "대표를", "대표의", "대표에",
        "씨가", "씨는", "씨를", "씨의", "씨에",
        "측은", "측이", "측을", "측의",
        # 뉴스 상투어
        "기자", "뉴스", "서울", "따르면", "대해", "위해",
        "밝혔다", "말했다", "전했다", "설명했다", "강조했다",
        "나타났다", "알려졌다", "예정이다", "계획이다",
        "했다고", "했다며", "있다고", "있다며",
        "이번", "지난", "오는", "현재", "최근", "이미", "아직",
        "관련", "내용", "결과", "사실", "경우", "문제", "통해",
        "전날", "당일", "오후", "오전", "해당", "당시",
        # 지시·접속사
        "또한", "그리고", "하지만", "그러나", "따라서", "그래서",
        "한편", "다만", "또", "및", "등", "등의", "등을", "등이",
        "특히", "반면", "이에", "이어", "그중",
    ],
    "en": [
        # 기본 불용어
        "the", "to", "of", "and", "in", "is", "it", "that", "for",
        "on", "are", "as", "with", "his", "they", "at", "be",
        "this", "have", "from", "or", "had", "by", "not", "but",
        "what", "all", "were", "we", "when", "your", "can",
        "there", "an", "if", "will", "up", "about", "which", "who",
        "has", "more", "been", "its", "would", "was", "she", "he",
        "you", "may", "their", "than", "do", "into", "our", "after",
        "how", "so", "could", "over", "other", "also", "just",
        "then", "now", "any", "out", "only", "still", "even",
        "while", "where", "although", "because", "since",
        "these", "those", "some", "many", "most", "much", "such",
        "every", "each", "both", "few", "own", "same",
        # 수사·부사
        "one", "two", "three", "four", "five", "six",
        "day", "days", "week", "weeks", "month", "months",
        "around", "between", "through", "during", "within",
        "high", "low", "large", "small", "long", "short",
        "make", "take", "get", "use", "used", "using",
        # 뉴스 상투어
        "said", "says", "say", "told", "reported", "announced",
        "according", "year", "years", "first", "last", "new",
        "officials", "government", "time", "percent", "people",
        "study", "studies", "latest", "recent", "major", "key",
        "like", "well", "come", "came", "going", "make", "made",
    ],
    "ja": [
        # 조동사·어미
        "です", "ます", "した", "から", "また", "そして", "しかし",
        "という", "として", "について", "における", "に対して",
        "によると", "によれば", "ている", "された", "される",
        "って", "だが", "では", "には", "ため", "など", "より",
        "これ", "それ", "あれ", "この", "その", "あの",
        "つまり", "ちなみに", "なるほど", "ただし", "一方で",
        "本記事では", "に出演", "その結果", "と話す", "と言う",
        # 노이즈 단어 (UI, 이미지, 링크)
        "写真", "画像", "記事", "配信", "次へ", "前へ",
        "次ページは", "ページ", "関連記事", "動画",
        "コメント", "シェア", "ニュース",
        "images", "com", "the", "00", "http",
        # 날짜·숫자 패턴
        "4日", "5日", "6日", "1日", "2日", "3日",
        "5月", "4月", "5月6日", "今週", "来週",
        # 부사·접속사
        "さらに", "一方", "ただ", "なお", "すでに",
        "今年", "昨年", "今月", "今回", "今後",
        "日本", "東京", "国内", "海外",
        # 뉴스사 이름 (출처 표기가 본문에 포함됨)
        "朝日新聞社", "報知新聞社", "読売新聞", "毎日新聞",
        "産経新聞", "共同通信", "時事通信", "NHK",
        "岩手めんこいテレビ", "テレビ朝日", "フジテレビ",
        # 뉴스 상투어
        "と語った", "と話した", "と述べた", "と明らかにした",
        "と語る", "と話す", "と述べる",
        "速報", "前編", "後編", "独占",
        "との", "おり", "られた", "れた", "いる",
    ],
    "ar": [
        # 전치사
        "في", "من", "على", "إلى", "أن", "عن", "مع", "بعد", "قبل",
        "عند", "خلال", "حول", "بين", "تحت", "فوق",
        # 접속사·조동사
        "كان", "هذا", "التي", "كل", "لا", "هو", "هي",
        "وقد", "وأن", "وهو", "وهي", "وكان",
        "أو", "إذ", "حيث", "بينما", "عندما", "كما",
        "هذه", "ذلك", "تلك", "أنه", "أنها",
        "لهم", "لها", "منه", "منها", "عنه", "عنها",
        # 뉴스 상투어
        "قال", "أكد", "أشار", "وأوضح", "وأضاف",
        "ما", "لم", "لن", "ليس", "غير", "حتى",
        "وفق", "وفقا", "وفقًا", "قد",
    ],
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

    # 데이터 규모에 비례한 n_neighbors: 소규모엔 국소 구조, 대규모엔 전역 구조 반영
    n_neighbors = max(15, min(50, int(len(texts) ** 0.5)))
    umap_model = UMAP(n_components=10, n_neighbors=n_neighbors, min_dist=0.0, metric="cosine", random_state=42)
    hdbscan_model = HDBSCAN(min_cluster_size=min_cluster_size, metric="euclidean", cluster_selection_method="eom",
                            prediction_data=True)

    def _make_topic_model(min_df: int) -> BERTopic:
        vectorizer = CountVectorizer(
            stop_words=stop_words,
            min_df=min_df,
            max_df=0.90,
        )
        return BERTopic(
            umap_model=umap_model,
            hdbscan_model=hdbscan_model,
            vectorizer_model=vectorizer,
            language="multilingual",
            calculate_probabilities=False,
            verbose=False,
        )

    topic_model = _make_topic_model(min_df=2)
    try:
        topics, _ = topic_model.fit_transform(texts, embeddings)
    except ValueError as e:
        if "max_df" not in str(e):
            raise
        # 클러스터 수가 너무 적어 max_df < min_df 충돌 → min_df=1로 재시도
        logger.warning("[cluster] %s CountVectorizer 파라미터 충돌 (클러스터 수 부족) — min_df=1로 재시도", country_name)
        topic_model = _make_topic_model(min_df=1)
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

    total = len(topics)
    noise_count = sum(1 for t in topics if t == -1)
    noise_ratio = noise_count / total if total else 0
    cluster_count = len(set(t for t in topics if t != -1))

    umap_embeddings = topic_model.umap_model.embedding_
    valid_mask = np.array(topics) != -1
    sil_score = None
    if valid_mask.sum() >= 2 and cluster_count >= 2:
        sil_score = silhouette_score(umap_embeddings[valid_mask], np.array(topics)[valid_mask])

    logger.info(
        "[cluster-metric] %s | 전체 %d건 | 클러스터 %d개 | 노이즈 %d건(%.1f%%) | Silhouette %.3f",
        country_name, total, cluster_count, noise_count, noise_ratio * 100,
        sil_score if sil_score is not None else float("nan"),
    )

    topics, results = _assign_noise_to_nearest(topics, embeddings, results)

    return topic_model, topics, results


def _assign_noise_to_nearest(
    topics: list[int],
    embeddings: np.ndarray,
    results: list[ClusterResult],
    threshold: float = 0.60,
) -> tuple[list[int], list[ClusterResult]]:
    """noise(-1) 기사를 가장 가까운 클러스터 centroid에 후처리 배정.
    threshold 미만이면 노이즈로 유지 — 완전히 무관한 기사가 억지로 배정되는 것을 방지.
    """
    if not results:
        return topics, results

    centroid_ids = [r.topic_id for r in results]
    centroid_matrix = np.stack([
        np.mean(embeddings[r.article_indices], axis=0) for r in results
    ])

    topics = list(topics)
    noise_indices = [i for i, t in enumerate(topics) if t == -1]
    if not noise_indices:
        return topics, results

    sims = cosine_similarity(embeddings[noise_indices], centroid_matrix)

    new_assignments: dict[int, list[int]] = {r.topic_id: [] for r in results}
    reassigned = 0
    for local_i, global_i in enumerate(noise_indices):
        best_local = int(np.argmax(sims[local_i]))
        if sims[local_i, best_local] >= threshold:
            tid = centroid_ids[best_local]
            topics[global_i] = tid
            new_assignments[tid].append(global_i)
            reassigned += 1

    updated = []
    for r in results:
        merged_indices = r.article_indices + new_assignments[r.topic_id]
        updated.append(ClusterResult(
            topic_id=r.topic_id,
            rank=r.rank,
            article_count=len(merged_indices),
            keywords=r.keywords,
            article_indices=merged_indices,
        ))

    logger.info(
        "[cluster-noise] 노이즈 %d건 중 %d건 재배정 완료 (threshold=%.2f)",
        len(noise_indices), reassigned, threshold,
    )

    # 노이즈 재배정 후 article_count가 바뀌므로 rank를 재정렬
    updated.sort(key=lambda r: r.article_count, reverse=True)
    for new_rank, r in enumerate(updated, start=1):
        r.rank = new_rank

    return topics, updated


def build_issue_clusters(articles_by_country: dict[str, list[Article]], embeddings_dict: dict[str, np.ndarray]) -> dict[str, dict]:
    from app.clustering.embedder import embed_documents
    output: dict[str, dict] = {}
    final_summary = {}

    for country_code, articles in articles_by_country.items():
        if not articles: continue

        country_name = articles[0].country
        lang_code = articles[0].lang  # country_code(kr/us/jp/sa) ≠ lang_code(ko/en/ja/ar)
        texts = [a.clean_text for a in articles]

        if len(texts) < 20:
            logger.warning("[cluster] %s 기사 수 부족 (%d건) — 최소 20건 필요, 건너뜀", country_name, len(texts))
            continue

        # 기사 수에 비례한 min_cluster_size: 소규모에서 너무 커서 클러스터가 안 생기는 문제 방지
        # 100건 미만: 3, 100~200건: 4, 200건 초과: 5
        min_size = 3 if len(texts) < 100 else (4 if len(texts) < 200 else 5)

        logger.info(f"[cluster] {country_name}({country_code}/{lang_code}) 분석 시작: {len(texts)}건")
        # embeddings = embed_documents(texts)
        embeddings = embeddings_dict.get(country_code)

        if embeddings is None:
            logger.warning(f"[cluster] {country_code}에 대한 임베딩 데이터가 없습니다. 건너뜁니다.")
            continue
            
        # 분석 실행 (언어 코드 전달)
        model, topics, results = _run_bertopic(texts, embeddings, country_name, lang_code, min_size)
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