from __future__ import annotations
from datetime import datetime
from pydantic import BaseModel, model_validator
from uuid import UUID
from typing import Optional

class Article(BaseModel):
    id: Optional[UUID] = None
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

    @model_validator(mode="after")
    def compute_content_len(self) -> "Article":
        if self.content_len == 0:
            self.content_len = len(self.content)
        return self


class ClusterResult(BaseModel):
    topic_id:        int
    rank:            int
    article_count:   int
    keywords:        str
    issue_name:      str = ""   # MVP에서는 비어있음, Gemini 추가 후 채워짐
    article_indices: list[int]
