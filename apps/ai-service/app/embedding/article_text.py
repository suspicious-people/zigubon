from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any


@dataclass(frozen=True)
class ArticleEmbeddingChunk:
    chunk_index: int
    chunk_text: str
    chunk_text_hash: str


@dataclass(frozen=True)
class ArticleEmbeddingDocument:
    article_id: str
    embedding_text: str
    embedding_text_hash: str
    chunks: list[ArticleEmbeddingChunk] = field(default_factory=list)
    should_skip: bool = False
    skip_reason: str | None = None


def build_hash(*parts: object) -> str:
    digest = hashlib.sha256()
    for part in parts:
        text = "" if part is None else str(part)
        encoded = text.encode("utf-8")
        digest.update(str(len(encoded)).encode("ascii"))
        digest.update(b":")
        digest.update(encoded)
        digest.update(b"|")
    return digest.hexdigest()


def build_article_embedding_document(
    article: Any,
    *,
    embedding_model: str,
    article_embedding_version: str,
    chunk_embedding_version: str,
    chunk_chars: int,
    chunk_overlap_chars: int,
    min_content_chars: int,
) -> ArticleEmbeddingDocument:
    article_id = _normalize_text(_get_value(article, "id"))
    title = _normalize_text(_get_value(article, "title"))
    content = _normalize_multiline(_get_value(article, "content"))

    if len(_normalize_text(f"{title} {content}")) < min_content_chars:
        return ArticleEmbeddingDocument(
            article_id=article_id,
            embedding_text="",
            embedding_text_hash="",
            should_skip=True,
            skip_reason="content_too_short",
        )

    embedding_text = _build_embedding_text(article, title=title, content=content)
    embedding_text_hash = build_hash(
        article_embedding_version,
        embedding_model,
        embedding_text,
    )

    chunks = [
        ArticleEmbeddingChunk(
            chunk_index=index,
            chunk_text=chunk_text,
            chunk_text_hash=build_hash(
                chunk_embedding_version,
                embedding_model,
                index,
                chunk_text,
            ),
        )
        for index, chunk_text in enumerate(
            split_text_into_chunks(
                embedding_text,
                chunk_chars=chunk_chars,
                overlap_chars=chunk_overlap_chars,
            )
        )
    ]

    return ArticleEmbeddingDocument(
        article_id=article_id,
        embedding_text=embedding_text,
        embedding_text_hash=embedding_text_hash,
        chunks=chunks,
    )


def split_text_into_chunks(
    text: str,
    *,
    chunk_chars: int,
    overlap_chars: int,
) -> list[str]:
    if chunk_chars <= 0:
        raise ValueError("chunk_chars must be positive.")
    if overlap_chars < 0:
        raise ValueError("overlap_chars must be zero or positive.")
    if overlap_chars >= chunk_chars:
        raise ValueError("overlap_chars must be smaller than chunk_chars.")

    normalized = _normalize_multiline(text)
    if not normalized:
        return []
    if len(normalized) <= chunk_chars:
        return [normalized]

    chunks: list[str] = []
    start = 0
    while start < len(normalized):
        end = min(len(normalized), start + chunk_chars)
        chunk = normalized[start:end].strip()
        if chunk:
            chunks.append(chunk)
        if end >= len(normalized):
            break
        start = end - overlap_chars

    return chunks


def _build_embedding_text(article: Any, *, title: str, content: str) -> str:
    lines = [
        ("title", title),
        ("category", _normalize_text(_get_value(article, "category"))),
        ("language", _normalize_text(_get_value(article, "language", "lang"))),
        ("source", _normalize_text(_get_value(article, "source_name"))),
        ("published_at", _format_datetime(_get_value(article, "published_at"))),
        ("url", _normalize_text(_get_value(article, "url"))),
        ("content", content),
    ]
    return "\n".join(f"{key}: {value}" for key, value in lines if value)


def _get_value(article: Any, *keys: str) -> Any:
    for key in keys:
        if isinstance(article, dict) and key in article:
            return article[key]
        if hasattr(article, key):
            return getattr(article, key)
    return None


def _format_datetime(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, datetime):
        return value.isoformat()
    return _normalize_text(value)


def _normalize_multiline(value: Any) -> str:
    text = "" if value is None else str(value)
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = [_normalize_text(line) for line in text.split("\n")]
    return "\n".join(line for line in lines if line)


def _normalize_text(value: Any) -> str:
    text = "" if value is None else str(value)
    return re.sub(r"\s+", " ", text).strip()
