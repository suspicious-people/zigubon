"""
paraphrase-multilingual-MiniLM-L12-v2 로 텍스트를 임베딩 벡터로 변환.
50개 이상 언어를 하나의 벡터 공간에 매핑 → 다국어 기사에 필수.
모델은 최초 1회 로딩 후 재사용 (Singleton 패턴, 약 400MB).
"""
import logging

import numpy as np
from sentence_transformers import SentenceTransformer

logger = logging.getLogger("ai_service")

EMBEDDING_MODEL_NAME = "paraphrase-multilingual-MiniLM-L12-v2"
_model: SentenceTransformer | None = None


def _get_model() -> SentenceTransformer:
    global _model
    if _model is None:
        logger.info("[embedder] 모델 로딩 중 (최초 1회, 약 400MB)...")
        _model = SentenceTransformer(EMBEDDING_MODEL_NAME)
        logger.info("[embedder] 모델 로딩 완료")
    return _model


def embed_documents(
    documents: list[str],
    batch_size: int = 32,
    show_progress_bar: bool = True,
) -> np.ndarray:
    """
    texts → (N, 384) float32 ndarray
    비슷한 내용의 기사는 벡터 간 거리가 가깝다.
    """
    model = _get_model()
    logger.info("[embedder] 임베딩 생성: %d건", len(documents))
    embeddings = model.encode(
        documents,
        batch_size=batch_size,
        show_progress_bar=show_progress_bar,
        convert_to_numpy=True,
    )
    logger.info("[embedder] 완료 — shape: %s", embeddings.shape)
    return embeddings
