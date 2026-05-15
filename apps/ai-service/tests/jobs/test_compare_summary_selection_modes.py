from __future__ import annotations

from dataclasses import replace

from app.jobs import compare_summary_selection_modes as comparison


def test_compare_issue_selection_modes_reports_mode_differences(monkeypatch):
    source_calls: list[tuple[bool, bool]] = []

    base_articles = [
        _article("base-1", "반도체 수출 증가", cluster_score=0.9, vector_similarity=0.3),
        _article("base-2", "반도체 투자 확대", cluster_score=0.8, vector_similarity=0.4),
    ]
    expansion_article = _article(
        "expanded-1",
        "반도체 공급망 재편",
        cluster_score=0.0,
        vector_similarity=0.95,
    )

    monkeypatch.setattr(
        comparison.summary_repo,
        "settings",
        replace(
            comparison.summary_repo.settings,
            news_summary_root_limit_per_country=3,
        ),
    )
    monkeypatch.setattr(
        comparison.summarizer,
        "settings",
        replace(
            comparison.summarizer.settings,
            news_summary_vector_candidate_limit=20,
            news_summary_root_max_articles=2,
        ),
    )

    def fake_sources(issue_id: str):
        source_calls.append(
            (
                comparison.summary_repo.settings.news_summary_vector_selection_enabled,
                comparison.summary_repo.settings.news_summary_vector_expansion_enabled,
            )
        )
        if comparison.summary_repo.settings.news_summary_vector_expansion_enabled:
            return [*base_articles, expansion_article]
        return base_articles

    monkeypatch.setattr(
        comparison.summary_repo,
        "find_current_issue_summary_source_articles",
        fake_sources,
    )
    monkeypatch.setattr(
        comparison.summary_repo,
        "find_issue_keywords",
        lambda issue_id: ["반도체"],
    )

    result = comparison.compare_issue_selection_modes(
        {
            "id": "issue-1",
            "issue_type": "ROOT",
            "title": "반도체 공급망",
            "country_code": "KOR",
            "country_name": "대한민국",
            "article_count": 3,
            "hot_score": 9.5,
        }
    )

    assert [mode["mode"] for mode in result["modes"]] == [
        "baseline_off",
        "pgvector_rerank_on",
        "hnsw_expansion_on",
    ]
    assert source_calls == [
        (False, False),
        (True, False),
        (True, True),
    ]
    assert result["modes"][0]["source_article_count"] == 2
    assert result["modes"][1]["vector_selection_enabled"] is True
    assert result["modes"][1]["vector_selection_applied"] is True
    assert result["modes"][2]["source_article_count"] == 3
    assert result["modes"][2]["source_ids_added_from_baseline"] == [
        "expanded-1"
    ]
    assert result["modes"][2]["candidate_count"] == 3
    assert "expanded-1" in result["modes"][2]["selected_article_ids"]
    assert result["modes"][2]["selected_ids_added_from_baseline"] == [
        "expanded-1"
    ]
    assert result["modes"][2]["fallback_type"] == "NORMAL"
    assert result["modes"][2]["llm_call_count"] == 0
    assert result["modes"][2]["elapsed_ms"] >= 0


def test_temporary_mode_settings_restores_module_settings():
    original_repo_settings = comparison.summary_repo.settings
    original_summarizer_settings = comparison.summarizer.settings
    original_weights = (
        comparison.summarizer.VECTOR_SELECTION_SIMILARITY_WEIGHT,
        comparison.summarizer.VECTOR_SELECTION_RANK_WEIGHT,
        comparison.summarizer.VECTOR_SELECTION_KEYWORD_WEIGHT,
        comparison.summarizer.VECTOR_SELECTION_RECENCY_WEIGHT,
    )

    with comparison._temporary_mode_settings(
        comparison.SelectionMode(
            name="test",
            vector_selection_enabled=True,
            vector_expansion_enabled=True,
            weight_profile=comparison.WEIGHT_PROFILES["b"],
        )
    ):
        assert comparison.summary_repo.settings.news_summary_vector_selection_enabled
        assert comparison.summary_repo.settings.news_summary_vector_expansion_enabled
        assert comparison.summarizer.settings.news_summary_vector_selection_enabled
        assert comparison.summarizer.settings.news_summary_vector_expansion_enabled
        assert comparison.summarizer.settings.news_summary_relevance_llm_enabled is False
        assert comparison.summarizer.VECTOR_SELECTION_SIMILARITY_WEIGHT == 0.25
        assert comparison.summarizer.VECTOR_SELECTION_RANK_WEIGHT == 0.40
        assert comparison.summarizer.VECTOR_SELECTION_KEYWORD_WEIGHT == 0.25
        assert comparison.summarizer.VECTOR_SELECTION_RECENCY_WEIGHT == 0.10

    assert comparison.summary_repo.settings is original_repo_settings
    assert comparison.summarizer.settings is original_summarizer_settings
    assert (
        comparison.summarizer.VECTOR_SELECTION_SIMILARITY_WEIGHT,
        comparison.summarizer.VECTOR_SELECTION_RANK_WEIGHT,
        comparison.summarizer.VECTOR_SELECTION_KEYWORD_WEIGHT,
        comparison.summarizer.VECTOR_SELECTION_RECENCY_WEIGHT,
    ) == original_weights


def test_all_weight_profiles_builds_distinct_vector_modes():
    modes = comparison._selection_modes_for_weight_profile("all")

    assert [mode.name for mode in modes] == [
        "baseline_off",
        "pgvector_rerank_on_current",
        "hnsw_expansion_on_current",
        "pgvector_rerank_on_a",
        "hnsw_expansion_on_a",
        "pgvector_rerank_on_b",
        "hnsw_expansion_on_b",
        "pgvector_rerank_on_c",
        "hnsw_expansion_on_c",
    ]
    assert modes[0].weight_profile is None
    assert modes[1].weight_profile == comparison.WEIGHT_PROFILES["current"]
    assert modes[-1].weight_profile == comparison.WEIGHT_PROFILES["c"]


def test_compare_pipeline_selection_modes_can_focus_low_source_issues(monkeypatch):
    source_articles_by_issue = {
        "issue-1": [
            _article("issue-1-article-1", "반도체 후보 1", 0.9, 0.9),
            _article("issue-1-article-2", "반도체 후보 2", 0.8, 0.8),
            _article("issue-1-article-3", "반도체 후보 3", 0.7, 0.7),
        ],
        "issue-2": [
            _article("issue-2-article-1", "반도체 후보 1", 0.9, 0.9),
            _article("issue-2-article-2", "반도체 후보 2", 0.8, 0.8),
        ],
        "issue-3": [
            _article("issue-3-article-1", "반도체 후보 1", 0.9, 0.9),
        ],
    }

    monkeypatch.setattr(
        comparison.summary_repo,
        "find_display_issue_summary_candidates",
        lambda pipeline_run_id, root_limit: [
            _issue("issue-1", "반도체 이슈 1"),
            _issue("issue-2", "반도체 이슈 2"),
            _issue("issue-3", "반도체 이슈 3"),
        ],
    )
    monkeypatch.setattr(
        comparison.summary_repo,
        "find_current_issue_summary_source_articles",
        lambda issue_id: source_articles_by_issue[issue_id],
    )
    monkeypatch.setattr(
        comparison.summary_repo,
        "find_issue_keywords",
        lambda issue_id: ["반도체"],
    )

    result = comparison.compare_pipeline_selection_modes(
        pipeline_run_id=123,
        root_limit_per_country=3,
        issue_limit=2,
        max_source_article_count=2,
        target_scan_limit=3,
    )

    assert result["max_source_article_count"] == 2
    assert result["target_scan_limit"] == 3
    assert [issue["issue_id"] for issue in result["issues"]] == [
        "issue-2",
        "issue-3",
    ]


def test_build_labeling_rows_reports_selected_changes():
    report = {
        "issues": [
            {
                "issue_id": "issue-1",
                "issue_type": "ROOT",
                "title": "반도체 공급망",
                "modes": [
                    {
                        "mode": "baseline_off",
                        "vector_selection_enabled": False,
                        "selected_ids_added_from_baseline": [],
                        "selected_ids_removed_from_baseline": [],
                        "selected_articles": [
                            {
                                "id": "removed-1",
                                "title": "제거 기사",
                                "source_name": "baseline",
                                "published_at": "2026-05-14T00:00:00+09:00",
                                "cluster_score": 0.4,
                                "vector_similarity": 0.3,
                                "keyword_overlap": 0.6,
                                "recency_score": 0.75,
                            }
                        ],
                    },
                    {
                        "mode": "pgvector_rerank_on",
                        "weight_profile": "current",
                        "vector_selection_enabled": True,
                        "source_ids_added_from_baseline": ["added-1"],
                        "selected_ids_added_from_baseline": ["added-1"],
                        "selected_ids_removed_from_baseline": ["removed-1"],
                        "selected_articles": [
                            {
                                "id": "kept-1",
                                "title": "유지 기사",
                                "source_name": "example",
                            },
                            {
                                "id": "added-1",
                                "title": "추가 기사",
                                "source_name": "example",
                                "published_at": "2026-05-15T00:00:00+09:00",
                                "cluster_score": 0.5,
                                "vector_similarity": 0.9,
                                "keyword_overlap": 0.75,
                                "recency_score": 1.0,
                            },
                        ],
                    },
                ],
            }
        ]
    }

    rows = comparison.build_labeling_rows(report)

    assert rows == [
        {
            "label": "",
            "issue_id": "issue-1",
            "issue_type": "ROOT",
            "issue_title": "반도체 공급망",
            "mode": "pgvector_rerank_on",
            "weight_profile": "current",
            "change_type": "selected_added",
            "source_mode": "source_added",
            "baseline_selected": False,
            "article_id": "added-1",
            "article_title": "추가 기사",
            "source_name": "example",
            "published_at": "2026-05-15T00:00:00+09:00",
            "cluster_score": 0.5,
            "vector_similarity": 0.9,
            "keyword_overlap": 0.75,
            "recency_score": 1.0,
            "selected_added_count": 1,
            "selected_removed_count": 1,
            "label_guide": "PASS/BROAD/WRONG",
        },
        {
            "label": "",
            "issue_id": "issue-1",
            "issue_type": "ROOT",
            "issue_title": "반도체 공급망",
            "mode": "pgvector_rerank_on",
            "weight_profile": "current",
            "change_type": "selected_removed",
            "source_mode": "source_existing",
            "baseline_selected": True,
            "article_id": "removed-1",
            "article_title": "제거 기사",
            "source_name": "baseline",
            "published_at": "2026-05-14T00:00:00+09:00",
            "cluster_score": 0.4,
            "vector_similarity": 0.3,
            "keyword_overlap": 0.6,
            "recency_score": 0.75,
            "selected_added_count": 1,
            "selected_removed_count": 1,
            "label_guide": "PASS/BROAD/WRONG",
        }
    ]


def test_write_labeling_tsv_includes_review_columns(capsys):
    report = {
        "issues": [
            {
                "issue_id": "issue-1",
                "issue_type": "ROOT",
                "title": "반도체 공급망",
                "modes": [
                    {
                        "mode": "pgvector_rerank_on",
                        "weight_profile": "current",
                        "vector_selection_enabled": True,
                        "source_ids_added_from_baseline": ["added-1"],
                        "selected_ids_added_from_baseline": ["added-1"],
                        "selected_ids_removed_from_baseline": [],
                        "selected_articles": [
                            {
                                "id": "added-1",
                                "title": "추가 기사",
                                "source_name": "example",
                                "published_at": "2026-05-15T00:00:00+09:00",
                                "cluster_score": 0.5,
                                "vector_similarity": 0.9,
                                "keyword_overlap": 0.75,
                                "recency_score": 1.0,
                            },
                        ],
                    },
                ],
            }
        ]
    }

    comparison.write_labeling_tsv(report)

    header = capsys.readouterr().out.splitlines()[0].split("\t")
    assert header == [
        "label",
        "issue_id",
        "issue_type",
        "issue_title",
        "mode",
        "weight_profile",
        "change_type",
        "source_mode",
        "baseline_selected",
        "article_id",
        "article_title",
        "source_name",
        "published_at",
        "cluster_score",
        "vector_similarity",
        "keyword_overlap",
        "recency_score",
        "selected_added_count",
        "selected_removed_count",
        "label_guide",
    ]


def _article(
    article_id: str,
    title: str,
    cluster_score: float,
    vector_similarity: float,
) -> dict[str, object]:
    return {
        "id": article_id,
        "title": title,
        "content": f"{title} 관련 본문입니다.",
        "url": f"https://example.com/{article_id}",
        "source_name": "example",
        "published_at": "2026-05-15T00:00:00+09:00",
        "language": "ko",
        "category": "economy",
        "cluster_score": cluster_score,
        "vector_similarity": vector_similarity,
    }


def _issue(issue_id: str, title: str) -> dict[str, object]:
    return {
        "id": issue_id,
        "issue_type": "ROOT",
        "title": title,
        "country_code": "KOR",
        "country_name": "대한민국",
        "article_count": 3,
        "hot_score": 9.5,
    }
