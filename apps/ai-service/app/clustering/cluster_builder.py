"""
Bottom-up HAC(Hierarchical Agglomerative Clustering)로 1차 클러스터링 수행.
전국가 동일 알고리즘 — Qwen3 다국어 임베딩을 L2 정규화 후 euclidean HAC 적용.
  1단계(SUB): 같은 사건 다른 보도를 tight하게 묶기 (sub_threshold)
  2단계(ROOT): SUB centroid 기반으로 같은 이슈 합치기 (root_threshold)
언어별 threshold는 _HAC_THRESHOLDS에서 관리.
BERTopic/_run_bertopic()은 레거시로 보존 (필요시 활성화 가능).
"""
import logging
from collections import Counter
from sklearn.metrics.pairwise import cosine_similarity
import numpy as np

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
):
    from bertopic import BERTopic
    from hdbscan import HDBSCAN
    from umap import UMAP
    import pandas as pd  # noqa: F401 (BERTopic 내부 의존)
    from sklearn.feature_extraction.text import CountVectorizer
    from sklearn.metrics import silhouette_score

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


# 언어별 HAC 임계값 (L2-정규화 후 euclidean distance)
# 변환 공식: cosine_sim = 1 - threshold² / 2
#   sub_threshold: 같은 사건 다른 보도 수준 (tight)
#   root_threshold: 같은 이슈/토픽 수준 (loose)
#   0.65 → cosine_sim ≈ 0.79
#   0.75 → cosine_sim ≈ 0.72
#   0.78 → cosine_sim ≈ 0.70
#   0.80 → cosine_sim ≈ 0.68
#   0.85 → cosine_sim ≈ 0.64
#   0.88 → cosine_sim ≈ 0.61
#   0.90 → cosine_sim ≈ 0.60
#   0.92 → cosine_sim ≈ 0.58
#   0.95 → cosine_sim ≈ 0.55
_HAC_THRESHOLDS: dict[str, tuple[float, float]] = {
    "ko": (0.75, 0.95),  # sub 완화: cosine≥0.72, root 완화: cosine≥0.55 (GNews 0건으로 HAC만 의존)
    "ja": (0.80, 0.95),  # sub 완화: cosine≥0.68, root 완화: cosine≥0.55 (클러스터 크기 가장 심각)
    "en": (0.65, 0.75),  # 현행 유지 (GNews 보강으로 충분)
    "ar": (0.65, 0.85),  # 현행 유지
    "zh": (0.75, 0.92),  # sub 완화: cosine≥0.72, root 완화: cosine≥0.58
    "pt": (0.65, 0.85),  # 현행 유지 (GNews 보강으로 충분)
    "ru": (0.78, 0.95),  # sub 완화: cosine≥0.70, root 완화: cosine≥0.55 (클러스터 크기 심각)
    "no": (0.68, 0.88),  # sub 소폭 완화: cosine≥0.77, root 완화: cosine≥0.61
    "fa": (0.80, 0.95),  # sub 완화: cosine≥0.68, root 완화: cosine≥0.55 (Tabnak RSS 단건 기사 多 → ja 수준으로 완화)
}
_HAC_DEFAULT = (0.65, 0.90)


def _run_hac(
    texts: list[str],
    embeddings: np.ndarray,
    country_name: str,
    top_n: int = 10,
    sub_threshold: float = 0.65,
    root_threshold: float = 0.90,
) -> tuple[None, list[int], list[ClusterResult], dict]:
    """
    Bottom-up Hierarchical Agglomerative Clustering.

    1단계 (SUB): 타이트한 클러스터 다수 생성 — 같은 사건의 다른 보도들
    2단계 (ROOT): SUB centroid 기반으로 느슨하게 합치기 — 같은 이슈/토픽

    BERTopic 대비 장점:
    - 결정적 (random_state 불필요)
    - 노이즈 없음 (모든 기사 배정)
    - 계층 구조 보장 (같은 토픽이 두 ROOT로 쪼개지는 문제 방지)

    threshold 기준 (정규화 후 euclidean = cosine distance):
    - euclidean 0.65 ≈ cosine_sim 0.79
    - euclidean 0.90 ≈ cosine_sim 0.60

    반환값 4번째 hac_meta: 덴드로그램 시각화에 필요한 메타데이터
    """
    from sklearn.cluster import AgglomerativeClustering
    from scipy.cluster.hierarchy import linkage as scipy_linkage
    from scipy.spatial.distance import pdist

    # cosine 거리를 euclidean으로 쓰기 위해 L2 정규화
    norms = np.linalg.norm(embeddings, axis=1, keepdims=True)
    normed = embeddings / np.maximum(norms, 1e-9)

    # 1단계: 타이트한 SUB 클러스터
    sub_labels: np.ndarray = AgglomerativeClustering(
        n_clusters=None,
        distance_threshold=sub_threshold,
        metric="euclidean",
        linkage="average",
    ).fit_predict(normed)

    n_sub = len(set(sub_labels))
    logger.info("[hac] %s — 1단계 SUB: %d개 클러스터", country_name, n_sub)

    # 2단계: SUB centroid 기반 ROOT 합치기
    unique_subs = sorted(set(sub_labels.tolist()))
    sub_centroids = np.stack([
        np.mean(normed[sub_labels == s], axis=0) for s in unique_subs
    ])
    c_norms = np.linalg.norm(sub_centroids, axis=1, keepdims=True)
    sub_centroids = sub_centroids / np.maximum(c_norms, 1e-9)

    root_labels_for_subs: np.ndarray = AgglomerativeClustering(
        n_clusters=None,
        distance_threshold=root_threshold,
        metric="euclidean",
        linkage="average",
    ).fit_predict(sub_centroids)

    sub_to_root = {s: int(root_labels_for_subs[i]) for i, s in enumerate(unique_subs)}
    article_root = [sub_to_root[int(s)] for s in sub_labels]

    n_root = len(set(article_root))
    logger.info("[hac] %s — 2단계 ROOT: %d개 클러스터", country_name, n_root)

    root_counts = Counter(article_root)
    top_roots = root_counts.most_common(top_n)

    results: list[ClusterResult] = []
    for rank, (root_id, count) in enumerate(top_roots, start=1):
        indices = [i for i, r in enumerate(article_root) if r == root_id]
        results.append(ClusterResult(
            topic_id=root_id,
            rank=rank,
            article_count=count,
            keywords="",
            article_indices=indices,
        ))

    # 덴드로그램용 메타데이터: SUB centroid 기반 scipy 링케이지 + 각 SUB 대표 제목
    sub_top_titles: dict[int, str] = {}
    for i, s in enumerate(unique_subs):
        mask = sub_labels == s
        sub_idx = np.where(mask)[0]
        sims = normed[sub_idx] @ sub_centroids[i]
        best = sub_idx[int(np.argmax(sims))]
        sub_top_titles[i] = texts[best][:40]

    pairwise = pdist(sub_centroids, metric="euclidean")
    linkage_matrix = scipy_linkage(pairwise, method="average")

    hac_meta = {
        "linkage_matrix": linkage_matrix,       # scipy 링케이지 (덴드로그램 입력)
        "sub_top_titles": sub_top_titles,        # leaf index → 대표 기사 제목
        "sub_to_root": sub_to_root,              # sub_cluster_id → root_id
        "unique_subs": unique_subs,              # sub_cluster_id 목록
        "sub_threshold": sub_threshold,          # SUB 컷 위치 표시용
        "root_threshold": root_threshold,        # ROOT 컷 위치 표시용
        "n_sub": n_sub,
        "n_root": n_root,
    }

    logger.info(
        "[hac-metric] %s | 전체 %d건 | ROOT %d개 | SUB %d개",
        country_name, len(texts), n_root, n_sub,
    )
    return None, article_root, results, hac_meta


def build_issue_clusters(articles_by_country: dict[str, list[Article]], embeddings_dict: dict[str, np.ndarray]) -> dict[str, dict]:
    from app.clustering.embedder import embed_documents
    output: dict[str, dict] = {}

    for country_code, articles in articles_by_country.items():
        if not articles: continue

        country_name = articles[0].country
        lang_code = articles[0].lang  # country_code(kr/us/jp/sa) ≠ lang_code(ko/en/ja/ar)
        texts = [a.clean_text for a in articles]

        if len(texts) < 20:
            logger.warning("[cluster] %s 기사 수 부족 (%d건) — 최소 20건 필요, 건너뜀", country_name, len(texts))
            continue

        logger.info(f"[cluster] {country_name}({country_code}/{lang_code}) 분석 시작: {len(texts)}건")
        embeddings = embeddings_dict.get(country_code)

        if embeddings is None:
            logger.warning(f"[cluster] {country_code}에 대한 임베딩 데이터가 없습니다. 건너뜁니다.")
            continue

        sub_thr, root_thr = _HAC_THRESHOLDS.get(lang_code, _HAC_DEFAULT)
        model, topics, results, hac_meta = _run_hac(
            texts, embeddings, country_name, top_n=10,
            sub_threshold=sub_thr, root_threshold=root_thr,
        )

        output[country_code] = {"model": model, "topics": topics, "results": results, "hac_meta": hac_meta}

        top_summary = ", ".join(f"{r.rank}위({r.article_count}건)" for r in results[:5])
        logger.info("[hac] %s TOP5: %s (이름은 Gemini 단계에서 부여)", country_name, top_summary)

    return output