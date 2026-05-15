from dataclasses import replace

from app.db.repos import summary_repo
from app.summarization import summarizer


def test_current_summary_sources_do_not_expand_when_vector_expansion_is_disabled(
    monkeypatch,
):
    base_articles = [_article("base-1")]
    expansion_called = False

    monkeypatch.setattr(
        summary_repo,
        "settings",
        replace(
            summary_repo.settings,
            news_summary_vector_expansion_enabled=False,
        ),
    )
    monkeypatch.setattr(
        summary_repo,
        "_find_issue_cluster_articles_paginated",
        lambda issue_id, limit: base_articles,
    )

    def fake_expansion(*args, **kwargs):
        nonlocal expansion_called
        expansion_called = True
        return [_article("expanded-1")]

    monkeypatch.setattr(
        summary_repo,
        "_find_issue_vector_expansion_articles",
        fake_expansion,
    )

    result = summary_repo.find_current_issue_summary_source_articles("issue-1")

    assert result == base_articles
    assert expansion_called is False


def test_current_summary_sources_expand_and_dedupe_when_vector_expansion_is_enabled(
    monkeypatch,
):
    base_articles = [_article("base-1"), _article("base-2")]
    expansion_articles = [
        _article("base-2"),
        _article("expanded-1", vector_similarity=0.91),
    ]

    monkeypatch.setattr(
        summary_repo,
        "settings",
        replace(
            summary_repo.settings,
            news_summary_vector_expansion_enabled=True,
            news_summary_vector_expansion_limit=2,
        ),
    )
    monkeypatch.setattr(
        summary_repo,
        "_find_issue_cluster_articles_paginated",
        lambda issue_id, limit: base_articles,
    )
    monkeypatch.setattr(summary_repo, "_find_issue_type", lambda issue_id: "ROOT")
    monkeypatch.setattr(
        summary_repo,
        "_find_issue_vector_expansion_articles",
        lambda issue_id, limit, excluded_article_ids: expansion_articles,
    )

    result = summary_repo.find_current_issue_summary_source_articles("issue-1")

    assert [article["id"] for article in result] == [
        "base-1",
        "base-2",
        "expanded-1",
    ]


def test_relevance_candidate_limit_includes_vector_expansion_limit(monkeypatch):
    monkeypatch.setattr(
        summarizer,
        "settings",
        replace(
            summarizer.settings,
            news_summary_relevance_max_candidate_articles=3,
            news_summary_vector_expansion_enabled=True,
            news_summary_vector_expansion_limit=2,
        ),
    )
    articles = [
        summarizer.NewsSummaryArticlePayload(
            id=f"article-{index}",
            title=f"기사 {index}",
        )
        for index in range(1, 7)
    ]

    result = summarizer._select_relevance_candidate_articles(articles)

    assert [article.id for article in result] == [
        "article-1",
        "article-2",
        "article-3",
        "article-4",
        "article-5",
    ]


def test_vector_expansion_query_keeps_hnsw_and_scope_safety(monkeypatch):
    executed: list[tuple[str, tuple[object, ...] | None]] = []

    monkeypatch.setattr(
        summary_repo,
        "settings",
        replace(
            summary_repo.settings,
            news_summary_vector_expansion_lookback_days=7,
            news_summary_hnsw_ef_search=120,
        ),
    )
    monkeypatch.setattr(
        summary_repo,
        "get_connection",
        lambda: _FakeConnection(executed),
    )

    result = summary_repo._find_issue_vector_expansion_articles(
        "00000000-0000-0000-0000-000000000001",
        3,
        ["00000000-0000-0000-0000-000000000010"],
    )

    assert result == []
    assert executed[0] == ("SET LOCAL hnsw.ef_search = 120", None)

    query, params = executed[1]
    assert "0::double precision AS cluster_score" in query
    assert "issue_vector.representative_country_id IS NULL" in query
    assert "article_countries.country_id = issue_vector.representative_country_id" in query
    assert "articles.original_language = issue_vector.representative_language_code" in query
    assert "ORDER BY articles.embedding <=> issue_vector.embedding" in query
    assert "ORDER BY 1 -" not in query
    assert "LIMIT %s" in query
    assert params == (
        "00000000-0000-0000-0000-000000000001",
        7,
        ["00000000-0000-0000-0000-000000000010"],
        3,
    )


def test_vector_expansion_skips_sub_issues_by_default(monkeypatch):
    expansion_called = False
    base_articles = [_article("article-1")]

    monkeypatch.setattr(
        summary_repo,
        "settings",
        replace(
            summary_repo.settings,
            news_summary_vector_expansion_enabled=True,
            news_summary_vector_expansion_include_sub_issues=False,
        ),
    )
    monkeypatch.setattr(summary_repo, "_find_issue_type", lambda issue_id: "SUB")

    def fake_expansion(*args, **kwargs):
        nonlocal expansion_called
        expansion_called = True
        return [_article("expanded-1")]

    monkeypatch.setattr(
        summary_repo,
        "_find_issue_vector_expansion_articles",
        fake_expansion,
    )

    result = summary_repo._expand_issue_summary_source_articles(
        "00000000-0000-0000-0000-000000000001",
        base_articles,
    )

    assert result == base_articles
    assert expansion_called is False


def test_vector_expansion_can_include_sub_issues_when_enabled(monkeypatch):
    base_articles = [_article("article-1")]

    monkeypatch.setattr(
        summary_repo,
        "settings",
        replace(
            summary_repo.settings,
            news_summary_vector_expansion_enabled=True,
            news_summary_vector_expansion_include_sub_issues=True,
            news_summary_vector_expansion_limit=3,
        ),
    )
    monkeypatch.setattr(summary_repo, "_find_issue_type", lambda issue_id: "SUB")
    monkeypatch.setattr(
        summary_repo,
        "_find_issue_vector_expansion_articles",
        lambda *args, **kwargs: [_article("expanded-1")],
    )

    result = summary_repo._expand_issue_summary_source_articles(
        "00000000-0000-0000-0000-000000000001",
        base_articles,
    )

    assert [article["id"] for article in result] == ["article-1", "expanded-1"]


def _article(article_id: str, vector_similarity: float | None = None) -> dict[str, object]:
    return {
        "id": article_id,
        "title": f"{article_id} title",
        "content": f"{article_id} content",
        "url": f"https://example.com/{article_id}",
        "source_name": "example",
        "published_at": "2026-05-15T00:00:00+00:00",
        "language": "ko",
        "category": "economy",
        "cluster_score": 0.5,
        "vector_similarity": vector_similarity,
    }


class _FakeConnection:
    def __init__(self, executed: list[tuple[str, tuple[object, ...] | None]]):
        self.executed = executed

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, traceback):
        return False

    def cursor(self):
        return _FakeCursor(self.executed)


class _FakeCursor:
    def __init__(self, executed: list[tuple[str, tuple[object, ...] | None]]):
        self.executed = executed

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, traceback):
        return False

    def execute(self, query: str, params: tuple[object, ...] | None = None):
        self.executed.append((query, params))

    def fetchall(self):
        return []
