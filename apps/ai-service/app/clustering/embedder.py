"""
Qwen3-Embedding-0.6B 로 텍스트를 임베딩 벡터로 변환.
MRL(Matryoshka Representation Learning) 지원: truncate_dim=1024
(pgvector HNSW 2000차원 제한 대응)
"""
import logging

import numpy as np
from sentence_transformers import SentenceTransformer

logger = logging.getLogger("ai_service")

EMBEDDING_MODEL_NAME = "Qwen/Qwen3-Embedding-0.6B"
_EMBEDDING_DIM = 1024
_MAX_SEQ_LENGTH = 512  # GPU 6GB 제한 대응
_model: SentenceTransformer | None = None


def _get_model() -> SentenceTransformer:
    global _model
    if _model is None:
        logger.info("[embedder] 모델 로딩 중 (최초 1회): %s", EMBEDDING_MODEL_NAME)
        _model = SentenceTransformer(
            EMBEDDING_MODEL_NAME,
            trust_remote_code=True,
            truncate_dim=_EMBEDDING_DIM,
        )
        _model.max_seq_length = _MAX_SEQ_LENGTH
        logger.info("[embedder] 모델 로딩 완료 — dim: %d, max_seq_length: %d", _EMBEDDING_DIM, _MAX_SEQ_LENGTH)
    return _model


def embed_documents(
    documents: list[str],
    batch_size: int = 8,
    show_progress_bar: bool = True,
) -> np.ndarray:
    """
    texts → (N, 1024) float32 ndarray
    비슷한 내용의 기사는 벡터 간 거리가 가깝다.
    """
    if not documents:
        return np.empty((0, _EMBEDDING_DIM), dtype=np.float32)

    model = _get_model()
    logger.info("[embedder] 임베딩 생성: %d건", len(documents))
    embeddings = model.encode(
        documents,
        batch_size=batch_size,
        show_progress_bar=show_progress_bar,
        convert_to_numpy=True,
    )
    logger.info("[embedder] 완료 — shape: %s", embeddings.shape)
    return embeddings.astype(np.float32)


def warm_up_embedding_model() -> None:
    """
    서비스 시작 시 모델 다운로드/로딩과 첫 encode 초기화를 미리 끝낸다.
    """
    logger.info("[embedder] warm-up 시작")
    embeddings = embed_documents(
        ["임베딩 모델 warm-up"],
        batch_size=1,
        show_progress_bar=False,
    )
    logger.info("[embedder] warm-up 완료 — shape: %s", embeddings.shape)
