import logging
import time

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, field_validator

from app.clustering.embedder import EMBEDDING_MODEL_NAME, embed_documents

router = APIRouter(prefix="/embeddings", tags=["embeddings"])
logger = logging.getLogger("ai_service.embeddings")

EMBEDDING_DIMENSION = 1024
MAX_EMBEDDING_TEXT_LENGTH = 6000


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
