import logging
import time

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, field_validator

from app.clustering.embedder import EMBEDDING_MODEL_NAME, embed_documents

router = APIRouter(prefix="/embeddings", tags=["embeddings"])
logger = logging.getLogger("ai_service.embeddings")

EMBEDDING_DIMENSION = 1024
MAX_EMBEDDING_TEXT_LENGTH = 6000
MAX_BATCH_EMBEDDING_TEXT_LENGTH = 600
MAX_BATCH_EMBEDDING_TEXT_COUNT = 32


class TextEmbeddingRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=MAX_EMBEDDING_TEXT_LENGTH)
    embedding_model: str = Field(EMBEDDING_MODEL_NAME, min_length=1)
    embedding_version: str = Field("user-onboarding-v1", min_length=1)

    @field_validator("text", "embedding_model", "embedding_version", mode="before")
    @classmethod
    def normalize_required_text(cls, value: object) -> str:
        if value is None:
            return ""
        return str(value).strip()


class TextEmbeddingResponse(BaseModel):
    embedding: list[float]
    model: str
    dimension: int


class TextEmbeddingBatchRequest(BaseModel):
    texts: list[str] = Field(
        ...,
        min_length=1,
        max_length=MAX_BATCH_EMBEDDING_TEXT_COUNT,
    )
    embedding_model: str = Field(EMBEDDING_MODEL_NAME, min_length=1)
    embedding_version: str = Field("qwen3-embedding-v1", min_length=1)

    @field_validator("texts", mode="before")
    @classmethod
    def normalize_texts(cls, value: object) -> list[str]:
        if not isinstance(value, list):
            return []
        return [
            str(item).strip()
            for item in value
            if item is not None and str(item).strip()
        ]

    @field_validator("embedding_model", "embedding_version", mode="before")
    @classmethod
    def normalize_required_text(cls, value: object) -> str:
        if value is None:
            return ""
        return str(value).strip()

    @field_validator("texts")
    @classmethod
    def validate_text_lengths(cls, value: list[str]) -> list[str]:
        if any(len(item) > MAX_BATCH_EMBEDDING_TEXT_LENGTH for item in value):
            raise ValueError("batch text is too long")
        return value


class TextEmbeddingBatchResponse(BaseModel):
    embeddings: list[list[float]]
    model: str
    dimension: int


@router.post("/text", response_model=TextEmbeddingResponse)
def create_text_embedding(
    payload: TextEmbeddingRequest,
    request: Request,
) -> TextEmbeddingResponse:
    trace_id = request.headers.get("x-chatbot-trace-id", "-")
    request_id = request.headers.get("x-request-id", "-")
    user_id = request.headers.get("x-user-id", "anonymous")
    request_type = request.headers.get("x-ai-request-type", "TEXT_EMBEDDING")
    started_at = time.perf_counter()

    if payload.embedding_model != EMBEDDING_MODEL_NAME:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported embedding_model: {payload.embedding_model}",
        )

    logger.info(
        "[embedding][%s] endpoint_received request_id=%s user_id=%s request_type=%s text_length=%s model=%s version=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        len(payload.text),
        payload.embedding_model,
        payload.embedding_version,
    )

    try:
        embeddings = embed_documents([payload.text], show_progress_bar=False)
    except Exception as exc:
        logger.exception(
            "[embedding][%s] endpoint_unexpected request_id=%s user_id=%s request_type=%s total_ms=%.1f",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
        )
        raise HTTPException(
            status_code=503,
            detail=f"Unexpected embedding failure: {exc.__class__.__name__}",
        ) from exc

    embedding = embeddings[0].astype(float).tolist()
    dimension = len(embedding)
    if dimension != EMBEDDING_DIMENSION:
        raise HTTPException(
            status_code=503,
            detail=f"Unexpected embedding dimension: {dimension}",
        )

    logger.info(
        "[embedding][%s] endpoint_completed request_id=%s user_id=%s request_type=%s total_ms=%.1f dimension=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        (time.perf_counter() - started_at) * 1000,
        dimension,
    )
    return TextEmbeddingResponse(
        embedding=embedding,
        model=EMBEDDING_MODEL_NAME,
        dimension=dimension,
    )


@router.post("/batch", response_model=TextEmbeddingBatchResponse)
def create_text_embedding_batch(
    payload: TextEmbeddingBatchRequest,
    request: Request,
) -> TextEmbeddingBatchResponse:
    trace_id = request.headers.get("x-chatbot-trace-id", "-")
    request_id = request.headers.get("x-request-id", "-")
    user_id = request.headers.get("x-user-id", "anonymous")
    request_type = request.headers.get("x-ai-request-type", "TEXT_EMBEDDING_BATCH")
    started_at = time.perf_counter()

    if payload.embedding_model != EMBEDDING_MODEL_NAME:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported embedding_model: {payload.embedding_model}",
        )

    logger.info(
        "[embedding-batch][%s] endpoint_received request_id=%s user_id=%s request_type=%s text_count=%s model=%s version=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        len(payload.texts),
        payload.embedding_model,
        payload.embedding_version,
    )

    try:
        embeddings = embed_documents(payload.texts, show_progress_bar=False)
    except Exception as exc:
        logger.exception(
            "[embedding-batch][%s] endpoint_unexpected request_id=%s user_id=%s request_type=%s total_ms=%.1f",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
        )
        raise HTTPException(
            status_code=503,
            detail=f"Unexpected embedding failure: {exc.__class__.__name__}",
        ) from exc

    result = [embedding.astype(float).tolist() for embedding in embeddings]
    dimension = len(result[0]) if result else 0
    if dimension != EMBEDDING_DIMENSION or any(len(item) != EMBEDDING_DIMENSION for item in result):
        raise HTTPException(
            status_code=503,
            detail=f"Unexpected embedding dimension: {dimension}",
        )

    logger.info(
        "[embedding-batch][%s] endpoint_completed request_id=%s user_id=%s request_type=%s total_ms=%.1f text_count=%s dimension=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        (time.perf_counter() - started_at) * 1000,
        len(payload.texts),
        dimension,
    )
    return TextEmbeddingBatchResponse(
        embeddings=result,
        model=EMBEDDING_MODEL_NAME,
        dimension=dimension,
    )
