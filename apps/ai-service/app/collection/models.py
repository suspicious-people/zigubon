from __future__ import annotations
from datetime import datetime
from pydantic import BaseModel, field_validator


class Article(BaseModel):
    title:        str
    content:      str
    url:          str
    category:     str
    published_at: datetime
    collected_at: datetime
    source_name:  str
    country:      str
    country_code: str       # ISO 3166-1 ("jp", "sa", "kr", "us")
    lang:         str       # ISO 639-1 ("ja", "ar", "ko", "en")
    content_len:  int = 0
    clean_text:   str = ""  # preprocess 단계에서 채워짐

    @field_validator("content_len", mode="before")
    @classmethod
    def set_content_len(cls, v, info):
        if v == 0 and "content" in info.data:
            return len(info.data["content"])
        return v


class ClusterResult(BaseModel):
    topic_id:        int
    rank:            int
    article_count:   int
    keywords:        str
    issue_name:      str = ""   # MVP에서는 비어있음, Gemini 추가 후 채워짐
    article_indices: list[int]
