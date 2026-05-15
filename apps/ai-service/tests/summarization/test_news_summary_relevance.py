from __future__ import annotations

import json
from dataclasses import replace

from app.summarization import summarizer
from app.summarization.summarizer import (
    NewsSummaryRequest,
    NewsSummaryServiceError,
    summarize_news_issue,
)


SUMMARY_TEXT = "반도체 수출이 늘고 있어요. 기업 실적 기대도 이어지고 있어요."
BACKGROUND_TEXT = """수요가 커졌어요 - 배경
AI 서버 수요가 늘면서 반도체 수출 흐름이 중요하게 다뤄지고 있어요.

수출 지표가 움직였어요 - 전개
최근 수출 증가 소식이 나오며 경기 회복 기대가 함께 언급되고 있어요.

지속 여부를 봐야 해요 - 현재 상황
현재는 수요가 계속 이어질지와 품목 의존이 커지는 흐름을 함께 살펴볼 필요가 있어요."""


def test_summarize_news_issue_uses_only_relevance_approved_articles(monkeypatch):
    _enable_llm(monkeypatch)
    captured_summary_article_ids: list[str] = []

    def fake_relevance_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        return _llm_response(
            {
                "article_relevance_results": [
                    _decision("article-1", "include"),
                    _decision("article-2", "exclude"),
                ]
            }
        )

    def fake_summary_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        captured_summary_article_ids.extend(article.id for article in prompt_articles)
        return _summary_response()

    monkeypatch.setattr(
        summarizer,
        "_request_article_relevance_completion",
        fake_relevance_completion,
    )
    monkeypatch.setattr(summarizer, "_request_chat_completion", fake_summary_completion)

    result = summarize_news_issue(_request(), trace_id="test-relevance")

    assert captured_summary_article_ids == ["article-1"]
    assert result.used_article_ids == ["article-1"]
    assert "article_relevance_llm_checked" in result.warnings
    assert "irrelevant_articles_removed" in result.warnings


def test_summarize_news_issue_logs_generation_metrics(monkeypatch):
    _enable_llm(monkeypatch)

    def fake_relevance_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        return _llm_response(
            {
                "article_relevance_results": [
                    _decision("article-1", "include"),
                    _decision("article-2", "exclude"),
                ]
            }
        )

    def fake_summary_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        return _summary_response()

    monkeypatch.setattr(
        summarizer,
        "_request_article_relevance_completion",
        fake_relevance_completion,
    )
    monkeypatch.setattr(summarizer, "_request_chat_completion", fake_summary_completion)
    logged_messages: list[str] = []

    def fake_log_info(message: str, *args: object) -> None:
        logged_messages.append(message % args)

    monkeypatch.setattr(summarizer.logger, "info", fake_log_info)

    result = summarize_news_issue(_request(), trace_id="test-summary-metrics")

    assert result.fallback_type == "NORMAL"
    metrics_log = "\n".join(logged_messages)
    assert "candidate_count=2" in metrics_log
    assert "selected_count=1" in metrics_log
    assert "used_article_count=1" in metrics_log
    assert "fallback_type=NORMAL" in metrics_log
    assert "llm_call_count=2" in metrics_log
    assert "repair_call_count=0" in metrics_log


def test_relevance_continues_until_summary_article_target_is_filled(monkeypatch):
    _enable_llm(monkeypatch)
    request_payload = _request_with_articles(16)
    captured_relevance_batches: list[list[str]] = []
    captured_summary_article_ids: list[str] = []

    def fake_relevance_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        batch_ids = [article.id for article in prompt_articles]
        captured_relevance_batches.append(batch_ids)
        if batch_ids[0] == "article-1":
            return _llm_response(
                {
                    "article_relevance_results": [
                        _decision(f"article-{index}", "include")
                        for index in range(1, 8)
                    ]
                    + [
                        _decision(f"article-{index}", "exclude")
                        for index in range(8, 13)
                    ]
                }
            )
        return _llm_response(
            {
                "article_relevance_results": [
                    _decision("article-13", "include"),
                    *[
                        _decision(f"article-{index}", "exclude")
                        for index in range(14, 17)
                    ],
                ]
            }
        )

    def fake_summary_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        captured_summary_article_ids.extend(article.id for article in prompt_articles)
        return _summary_response()

    monkeypatch.setattr(
        summarizer,
        "_request_article_relevance_completion",
        fake_relevance_completion,
    )
    monkeypatch.setattr(summarizer, "_request_chat_completion", fake_summary_completion)

    result = summarize_news_issue(request_payload, trace_id="test-relevance-fill")

    assert captured_relevance_batches == [
        [f"article-{index}" for index in range(1, 13)],
        [f"article-{index}" for index in range(13, 17)],
    ]
    assert captured_summary_article_ids == [
        *[f"article-{index}" for index in range(1, 8)],
        "article-13",
    ]
    assert result.used_article_ids == captured_summary_article_ids


def test_relevance_reviews_wider_pool_but_summary_uses_capped_articles(
    monkeypatch,
):
    _enable_llm(monkeypatch)
    request_payload = _request_with_articles(14)
    captured_relevance_article_ids: list[str] = []
    captured_summary_article_ids: list[str] = []

    def fake_relevance_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        captured_relevance_article_ids.extend(
            article.id for article in prompt_articles
        )
        return _llm_response(
            {
                "article_relevance_results": [
                    _decision(article.id, "include") for article in prompt_articles
                ]
            }
        )

    def fake_summary_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        captured_summary_article_ids.extend(article.id for article in prompt_articles)
        return _summary_response()

    monkeypatch.setattr(
        summarizer,
        "_request_article_relevance_completion",
        fake_relevance_completion,
    )
    monkeypatch.setattr(summarizer, "_request_chat_completion", fake_summary_completion)

    result = summarize_news_issue(request_payload, trace_id="test-relevance-limit")

    assert captured_relevance_article_ids == [
        f"article-{index}" for index in range(1, 13)
    ]
    assert len(captured_summary_article_ids) == 8
    assert set(captured_summary_article_ids).issubset(
        {f"article-{index}" for index in range(1, 13)}
    )
    assert result.used_article_ids == captured_summary_article_ids
    assert "summary_article_limit_applied" in result.warnings
    assert "relevance_scan_stopped_after_target" in result.warnings


def test_uncertain_articles_are_reviewed_before_summary(monkeypatch):
    _enable_llm(monkeypatch)
    reviewed_article_ids: list[str] = []
    captured_summary_article_ids: list[str] = []

    def fake_relevance_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        return _llm_response(
            {
                "article_relevance_results": [
                    _decision("article-1", "uncertain"),
                    _decision("article-2", "exclude"),
                ]
            }
        )

    def fake_relevance_review_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        reviewed_article_ids.extend(article.id for article in prompt_articles)
        return _llm_response(
            {
                "article_relevance_results": [
                    _decision("article-1", "include"),
                ]
            }
        )

    def fake_summary_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        captured_summary_article_ids.extend(article.id for article in prompt_articles)
        return _summary_response()

    monkeypatch.setattr(
        summarizer,
        "_request_article_relevance_completion",
        fake_relevance_completion,
    )
    monkeypatch.setattr(
        summarizer,
        "_request_article_relevance_review_completion",
        fake_relevance_review_completion,
    )
    monkeypatch.setattr(summarizer, "_request_chat_completion", fake_summary_completion)

    result = summarize_news_issue(_request(), trace_id="test-relevance-review")

    assert reviewed_article_ids == ["article-1"]
    assert captured_summary_article_ids == ["article-1"]
    assert "uncertain_articles_reviewed" in result.warnings


def test_summarize_news_issue_returns_extractive_fallback_when_relevance_rejects_every_article(
    monkeypatch,
):
    _enable_llm(monkeypatch)
    summary_called = False

    def fake_relevance_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        return _llm_response(
            {
                "article_relevance_results": [
                    _decision(article.id, "exclude")
                    for article in prompt_articles
                ]
            }
        )

    def fake_summary_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        nonlocal summary_called
        summary_called = True
        return _summary_response()

    monkeypatch.setattr(
        summarizer,
        "_request_article_relevance_completion",
        fake_relevance_completion,
    )
    monkeypatch.setattr(summarizer, "_request_chat_completion", fake_summary_completion)

    result = summarize_news_issue(_request(), trace_id="test-relevance-empty")

    assert summary_called is False
    assert result.fallback_type == "EXTRACTIVE_FALLBACK"
    assert result.used_article_ids == ["article-1"]
    assert "relevance_rejected_all" in result.warnings
    assert "extractive_fallback" in result.warnings


def test_extractive_fallback_uses_only_relevance_approved_articles(monkeypatch):
    _enable_llm(monkeypatch)

    def fake_relevance_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        return _llm_response(
            {
                "article_relevance_results": [
                    _decision("article-1", "include"),
                    _decision("article-2", "exclude"),
                ]
            }
        )

    def fake_summary_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        raise NewsSummaryServiceError("summary failed")

    monkeypatch.setattr(
        summarizer,
        "_request_article_relevance_completion",
        fake_relevance_completion,
    )
    monkeypatch.setattr(summarizer, "_request_chat_completion", fake_summary_completion)

    result = summarize_news_issue(_request(), trace_id="test-relevance-fallback")
    generated_text = f"{result.summary_ko}\n{result.background_ko}"

    assert result.used_article_ids == ["article-1"]
    assert result.fallback_type == "EXTRACTIVE_FALLBACK"
    assert "llm_request_failed" in result.warnings
    assert "extractive_fallback" in result.warnings
    assert "배우" not in generated_text
    assert "드라마" not in generated_text


def test_summarize_news_issue_uses_extractive_fallback_when_llm_is_unavailable(
    monkeypatch,
):
    monkeypatch.setattr(
        summarizer,
        "settings",
        replace(
            summarizer.settings,
            llm_provider="stub",
            gms_key="",
            news_summary_relevance_llm_enabled=True,
        ),
    )

    def fail_relevance_completion(*args, **kwargs):
        raise AssertionError("LLM relevance should not run without GMS")

    def fail_summary_completion(*args, **kwargs):
        raise AssertionError("LLM summary should not run without GMS")

    monkeypatch.setattr(
        summarizer,
        "_request_article_relevance_completion",
        fail_relevance_completion,
    )
    monkeypatch.setattr(summarizer, "_request_chat_completion", fail_summary_completion)

    result = summarize_news_issue(_request(), trace_id="test-llm-unavailable")

    assert result.fallback_type == "EXTRACTIVE_FALLBACK"
    assert result.used_article_ids == ["article-1"]
    assert "llm_provider_stub" in result.warnings
    assert "gms_key_missing" in result.warnings
    assert "extractive_fallback" in result.warnings


def test_summarize_news_issue_limits_repair_to_one_attempt(monkeypatch):
    _enable_llm(monkeypatch)
    repair_calls = 0

    def fake_relevance_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        return _llm_response(
            {
                "article_relevance_results": [
                    _decision("article-1", "include"),
                    _decision("article-2", "exclude"),
                ]
            }
        )

    def fake_summary_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        return _llm_response("not-json")

    def fake_repair_completion(
        request_payload: NewsSummaryRequest,
        raw_output: str,
        summary_text: str,
        background_text: str,
        reason: str,
        trace_id: str | None = None,
    ) -> dict[str, object]:
        nonlocal repair_calls
        repair_calls += 1
        return _llm_response(
            {
                "summary_ko": "Plain English summary.",
                "background_ko": BACKGROUND_TEXT,
            }
        )

    monkeypatch.setattr(
        summarizer,
        "_request_article_relevance_completion",
        fake_relevance_completion,
    )
    monkeypatch.setattr(summarizer, "_request_chat_completion", fake_summary_completion)
    monkeypatch.setattr(
        summarizer,
        "_request_repair_completion",
        fake_repair_completion,
    )

    result = summarize_news_issue(_request(), trace_id="test-repair-limit")

    assert repair_calls == 1
    assert result.fallback_type == "EXTRACTIVE_FALLBACK"
    assert "repair_succeeded" in result.warnings
    assert "repair_skipped_limit_reached" in result.warnings
    assert "extractive_fallback" in result.warnings


def test_article_relevance_prompt_filters_only_clearly_unrelated_articles():
    request_payload = _request()

    messages = summarizer._build_article_relevance_messages(
        request_payload,
        request_payload.articles,
    )
    system_prompt = messages[0]["content"]

    assert "완전히 관계없는 기사만 제외" in system_prompt
    assert "제목이나 본문 중 하나라도" in system_prompt
    assert "확실한 연결 고리는" in system_prompt
    assert "같은 고유명사" in system_prompt
    assert "직접적인 원인" in system_prompt
    assert "직접적인 결과" in system_prompt
    assert "애매하면 제외" not in system_prompt


def test_summarize_news_issue_uses_deterministic_relevance_by_default(monkeypatch):
    monkeypatch.setattr(
        summarizer,
        "settings",
        replace(
            summarizer.settings,
            llm_provider="openai",
            gms_key="test-key",
            news_summary_relevance_llm_enabled=False,
        ),
    )
    captured_summary_article_ids: list[str] = []

    def fail_relevance_completion(*args, **kwargs):
        raise AssertionError("LLM relevance should be disabled by default")

    def fake_summary_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        captured_summary_article_ids.extend(article.id for article in prompt_articles)
        return _summary_response()

    monkeypatch.setattr(
        summarizer,
        "_request_article_relevance_completion",
        fail_relevance_completion,
    )
    monkeypatch.setattr(summarizer, "_request_chat_completion", fake_summary_completion)

    result = summarize_news_issue(_request(), trace_id="test-deterministic")

    assert captured_summary_article_ids == ["article-1"]
    assert result.used_article_ids == ["article-1"]
    assert result.fallback_type == "NORMAL"
    assert "article_relevance_deterministic" in result.warnings
    assert "article_relevance_llm_checked" not in result.warnings


def test_vector_fields_are_ignored_when_vector_selection_is_disabled(monkeypatch):
    monkeypatch.setattr(
        summarizer,
        "settings",
        replace(
            summarizer.settings,
            llm_provider="openai",
            gms_key="test-key",
            news_summary_relevance_llm_enabled=False,
            news_summary_vector_selection_enabled=False,
        ),
    )
    captured_summary_article_ids: list[str] = []

    def fake_summary_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        captured_summary_article_ids.extend(article.id for article in prompt_articles)
        return _summary_response()

    monkeypatch.setattr(summarizer, "_request_chat_completion", fake_summary_completion)

    result = summarize_news_issue(
        _request_with_vector_articles(),
        trace_id="test-vector-off",
    )

    assert captured_summary_article_ids[0] == "article-1"
    assert result.used_article_ids == captured_summary_article_ids
    assert "vector_selection_applied" not in result.warnings


def test_vector_selection_reranks_existing_candidates_when_enabled(monkeypatch):
    _enable_vector_selection(monkeypatch)
    captured_summary_article_ids: list[str] = []
    logged_messages: list[str] = []

    def fake_summary_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        captured_summary_article_ids.extend(article.id for article in prompt_articles)
        return _summary_response()

    monkeypatch.setattr(summarizer, "_request_chat_completion", fake_summary_completion)
    monkeypatch.setattr(
        summarizer.logger,
        "info",
        lambda message, *args: logged_messages.append(message % args),
    )

    result = summarize_news_issue(
        _request_with_vector_articles(),
        trace_id="test-vector-rerank",
    )

    assert captured_summary_article_ids[0] == "article-2"
    assert result.used_article_ids == captured_summary_article_ids
    assert "vector_selection_applied" in result.warnings
    metrics_log = "\n".join(logged_messages)
    assert "vector_selection_enabled=True" in metrics_log
    assert "vector_eligible_count=3" in metrics_log
    assert "vector_selection_applied=True" in metrics_log
    assert "vector_fallback_to_deterministic=False" in metrics_log


def test_vector_selection_keeps_keyword_matched_article_ahead_of_weak_keyword_candidate(
    monkeypatch,
):
    _enable_vector_selection(monkeypatch)
    captured_summary_article_ids: list[str] = []
    request_payload = NewsSummaryRequest(
        issue_id="issue-1",
        issue_type="ROOT",
        title="TSMC 반도체 투자",
        keywords=["TSMC", "반도체", "투자"],
        country_code="TWN",
        country_name="대만",
        article_count=3,
        hot_score=88.0,
        articles=[
            {
                "id": "article-keyword",
                "title": "TSMC 반도체 투자 확대",
                "content": "TSMC가 반도체 생산과 설비 투자 계획을 발표했다.",
                "language": "ko",
                "category": "economy",
                "cluster_score": 0.9,
                "vector_similarity": 0.76,
            },
            {
                "id": "article-vector-only",
                "title": "아시아 증시 강세",
                "content": "여러 기술주가 상승했지만 특정 기업 투자 내용은 언급되지 않았다.",
                "language": "ko",
                "category": "economy",
                "cluster_score": 0.3,
                "vector_similarity": 0.98,
            },
            {
                "id": "article-third",
                "title": "반도체 장비 공급망",
                "content": "반도체 장비 공급망 관련 논의가 이어졌다.",
                "language": "ko",
                "category": "economy",
                "cluster_score": 0.5,
                "vector_similarity": 0.64,
            },
        ],
    )

    def fake_summary_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        captured_summary_article_ids.extend(article.id for article in prompt_articles)
        return _summary_response()

    monkeypatch.setattr(summarizer, "_request_chat_completion", fake_summary_completion)

    result = summarize_news_issue(request_payload, trace_id="test-vector-keyword")

    assert captured_summary_article_ids[0] == "article-keyword"
    assert "article-vector-only" in captured_summary_article_ids
    assert result.used_article_ids == captured_summary_article_ids
    assert "vector_selection_applied" in result.warnings


def test_issue_similarity_tokens_exclude_country_context():
    request_payload = NewsSummaryRequest(
        issue_id="issue-1",
        issue_type="ROOT",
        title="반도체 수출",
        keywords=[],
        country_code="KOR",
        country_name="대한민국",
        articles=[
            {
                "id": "article-1",
                "title": "반도체 수출 증가",
            }
        ],
    )

    tokens = summarizer._issue_similarity_tokens(request_payload)

    assert "반도체" in tokens
    assert "수출" in tokens
    assert "대한민국" not in tokens
    assert "kor" not in tokens


def test_vector_selection_falls_back_when_anchor_coverage_would_drop(monkeypatch):
    _enable_vector_selection(monkeypatch)
    monkeypatch.setattr(
        summarizer,
        "settings",
        replace(
            summarizer.settings,
            news_summary_root_max_articles=3,
            news_summary_vector_candidate_limit=20,
        ),
    )
    request_payload = NewsSummaryRequest(
        issue_id="issue-1",
        issue_type="ROOT",
        title="경찰 사칭 500만원 사기 체포",
        keywords=[],
        country_code="JPN",
        country_name="일본",
        article_count=6,
        hot_score=80.0,
        articles=[
            {
                "id": "article-1",
                "title": "경찰 사칭 사기 기사",
            }
        ],
    )
    candidates = [
        _candidate(
            "anchor-1",
            "경찰관 사칭 500만원 사기 사건 재구속",
            confidence=0.92,
            cluster_score=0.25,
            vector_similarity=0.25,
        ),
        _candidate(
            "anchor-2",
            "경찰 사칭 현금카드 사기 피해",
            confidence=0.90,
            cluster_score=0.24,
            vector_similarity=0.24,
        ),
        _candidate(
            "anchor-3",
            "500만원 편취 사기 피의자 체포",
            confidence=0.88,
            cluster_score=0.23,
            vector_similarity=0.23,
        ),
        _candidate(
            "broad-1",
            "회사 임원 870억 무등록 투자 권유 혐의로 체포",
            confidence=0.62,
            cluster_score=0.99,
            vector_similarity=0.99,
        ),
        _candidate(
            "broad-2",
            "주차 차량 지갑 절도 혐의 남성 체포",
            confidence=0.60,
            cluster_score=0.98,
            vector_similarity=0.98,
        ),
        _candidate(
            "broad-3",
            "성범죄 혐의 피의자 체포",
            confidence=0.58,
            cluster_score=0.97,
            vector_similarity=0.97,
        ),
    ]
    metrics = summarizer.NewsSummaryGenerationMetrics(candidate_count=len(candidates))

    selected_candidates, applied = summarizer._apply_vector_selection_scores(
        request_payload,
        candidates,
        metrics=metrics,
    )

    assert selected_candidates == candidates
    assert applied is False
    assert metrics.vector_fallback_to_deterministic is True


def test_vector_selection_falls_back_when_weak_broad_article_would_be_promoted(
    monkeypatch,
):
    _enable_vector_selection(monkeypatch)
    monkeypatch.setattr(
        summarizer,
        "settings",
        replace(
            summarizer.settings,
            news_summary_root_max_articles=2,
            news_summary_vector_candidate_limit=20,
        ),
    )
    request_payload = NewsSummaryRequest(
        issue_id="issue-1",
        issue_type="ROOT",
        title="신형 닛산 키ックス 와일드 디자인",
        keywords=[],
        country_code="JPN",
        country_name="일본",
        article_count=3,
        hot_score=80.0,
        articles=[
            {
                "id": "article-1",
                "title": "닛산 키ックス 와일드 디자인 공개",
            }
        ],
    )
    candidates = [
        _candidate(
            "anchor",
            "닛산 키ックス 와일드 디자인 공개",
            confidence=0.90,
            cluster_score=0.84,
            vector_similarity=0.73,
        ),
        _candidate(
            "baseline-broad",
            "인피니티 신형 QX65 디자인 반응",
            confidence=0.80,
            cluster_score=0.58,
            vector_similarity=0.58,
        ),
        _candidate(
            "vector-broad",
            "아우디 최대 SUV Q9 실내 최초 공개",
            confidence=0.70,
            cluster_score=0.69,
            vector_similarity=0.99,
        ),
    ]
    metrics = summarizer.NewsSummaryGenerationMetrics(candidate_count=len(candidates))

    selected_candidates, applied = summarizer._apply_vector_selection_scores(
        request_payload,
        candidates,
        metrics=metrics,
    )

    assert selected_candidates == candidates
    assert applied is False
    assert metrics.vector_fallback_to_deterministic is True


def test_vector_expansion_candidate_without_anchor_gets_no_hybrid_score(monkeypatch):
    _enable_vector_selection(monkeypatch)
    request_payload = NewsSummaryRequest(
        issue_id="issue-1",
        issue_type="SUB",
        title="JR 도카이 신형 특급 열차 공개",
        keywords=[],
        country_code="JPN",
        country_name="일본",
        articles=[
            {
                "id": "article-1",
                "title": "JR 도카이 특급 열차 공개",
            }
        ],
    )
    broad_expansion_candidate = _candidate(
        "expanded-broad",
        "로터스 신형 V8 슈퍼카 출시 예정",
        confidence=0.2,
        cluster_score=0.0,
        vector_similarity=0.99,
    )
    anchored_expansion_candidate = _candidate(
        "expanded-anchor",
        "JR 도카이 특급 열차 좌석 공개",
        confidence=0.2,
        cluster_score=0.0,
        vector_similarity=0.70,
    )

    assert (
        summarizer._vector_hybrid_score(
            request_payload,
            broad_expansion_candidate,
            rank=0,
        )
        == 0.0
    )
    assert (
        summarizer._vector_hybrid_score(
            request_payload,
            anchored_expansion_candidate,
            rank=1,
        )
        > 0.0
    )
    selected_candidates, applied = summarizer._apply_vector_selection_scores(
        request_payload,
        [broad_expansion_candidate, anchored_expansion_candidate],
    )

    assert applied is True
    assert [candidate.article.id for candidate in selected_candidates] == [
        "expanded-anchor"
    ]


def test_vector_selection_falls_back_to_deterministic_when_embeddings_are_missing(
    monkeypatch,
):
    _enable_vector_selection(monkeypatch)
    captured_summary_article_ids: list[str] = []

    def fake_summary_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        captured_summary_article_ids.extend(article.id for article in prompt_articles)
        return _summary_response()

    monkeypatch.setattr(summarizer, "_request_chat_completion", fake_summary_completion)

    result = summarize_news_issue(_request_with_articles(6), trace_id="test-no-vector")

    assert captured_summary_article_ids[0] == "article-1"
    assert result.used_article_ids == captured_summary_article_ids
    assert "article_relevance_deterministic" in result.warnings
    assert "vector_selection_applied" not in result.warnings


def test_vector_selection_falls_back_when_most_articles_have_no_vector_score(
    monkeypatch,
):
    _enable_vector_selection(monkeypatch)
    captured_summary_article_ids: list[str] = []
    request_payload = _request_with_vector_articles(article_count=9)
    patched_articles = []
    for index, article in enumerate(request_payload.articles):
        if index == 1:
            patched_articles.append(article)
            continue
        patched_articles.append(
            article.model_copy(
                update={
                    "cluster_score": None,
                    "vector_similarity": None,
                }
            )
        )
    request_payload = request_payload.model_copy(update={"articles": patched_articles})

    def fake_summary_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        captured_summary_article_ids.extend(article.id for article in prompt_articles)
        return _summary_response()

    monkeypatch.setattr(summarizer, "_request_chat_completion", fake_summary_completion)

    result = summarize_news_issue(
        request_payload,
        trace_id="test-mostly-no-vector",
    )

    assert captured_summary_article_ids[0] == "article-1"
    assert result.used_article_ids == captured_summary_article_ids
    assert "vector_selection_applied" not in result.warnings


def test_vector_selection_limits_root_issue_prompt_articles_to_eight(monkeypatch):
    _enable_vector_selection(monkeypatch)
    captured_summary_article_ids: list[str] = []

    def fake_summary_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        captured_summary_article_ids.extend(article.id for article in prompt_articles)
        return _summary_response()

    monkeypatch.setattr(summarizer, "_request_chat_completion", fake_summary_completion)

    result = summarize_news_issue(
        _request_with_vector_articles(article_count=10),
        trace_id="test-vector-root-limit",
    )

    assert len(captured_summary_article_ids) == 8
    assert result.used_article_ids == captured_summary_article_ids
    assert "vector_selection_applied" in result.warnings
    assert "summary_article_limit_applied" in result.warnings


def test_vector_selection_limits_sub_issue_prompt_articles_to_five(monkeypatch):
    _enable_vector_selection(monkeypatch)
    captured_summary_article_ids: list[str] = []
    request_payload = _request_with_vector_articles(article_count=9).model_copy(
        update={"issue_type": "SUB"}
    )

    def fake_summary_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        captured_summary_article_ids.extend(article.id for article in prompt_articles)
        return _summary_response()

    monkeypatch.setattr(summarizer, "_request_chat_completion", fake_summary_completion)

    result = summarize_news_issue(request_payload, trace_id="test-vector-sub-limit")

    assert len(captured_summary_article_ids) == 5
    assert result.used_article_ids == captured_summary_article_ids
    assert "vector_selection_applied" in result.warnings
    assert "summary_article_limit_applied" in result.warnings


def _enable_llm(monkeypatch):
    monkeypatch.setattr(
        summarizer,
        "settings",
        replace(
            summarizer.settings,
            llm_provider="openai",
            gms_key="test-key",
            news_summary_relevance_llm_enabled=True,
        ),
    )


def _enable_vector_selection(monkeypatch):
    monkeypatch.setattr(
        summarizer,
        "settings",
        replace(
            summarizer.settings,
            llm_provider="openai",
            gms_key="test-key",
            news_summary_relevance_llm_enabled=False,
            news_summary_vector_selection_enabled=True,
        ),
    )


def _request() -> NewsSummaryRequest:
    return NewsSummaryRequest(
        issue_id="issue-1",
        issue_type="ROOT",
        title="반도체 수출",
        keywords=["반도체", "수출"],
        country_code="KOR",
        country_name="대한민국",
        article_count=2,
        hot_score=90.0,
        articles=[
            {
                "id": "article-1",
                "title": "반도체 수출 증가",
                "content": "AI 서버 수요가 늘면서 한국 반도체 수출이 증가했다.",
                "language": "ko",
                "category": "economy",
            },
            {
                "id": "article-2",
                "title": "배우 신작 인터뷰",
                "content": "한 배우가 새 드라마 촬영 소감을 밝혔다.",
                "language": "ko",
                "category": "entertainment",
            },
        ],
    )


def _request_with_articles(article_count: int) -> NewsSummaryRequest:
    return NewsSummaryRequest(
        issue_id="issue-1",
        issue_type="ROOT",
        title="반도체 수출",
        keywords=["반도체", "수출"],
        country_code="KOR",
        country_name="대한민국",
        article_count=article_count,
        hot_score=90.0,
        articles=[
            {
                "id": f"article-{index}",
                "title": f"반도체 수출 관련 기사 {index}",
                "content": "AI 서버 수요와 한국 반도체 수출 증가 흐름을 다룬 기사입니다.",
                "language": "ko",
                "category": "economy",
            }
            for index in range(1, article_count + 1)
        ],
    )


def _request_with_vector_articles(article_count: int = 3) -> NewsSummaryRequest:
    articles = [
        {
            "id": f"article-{index}",
            "title": f"반도체 수출 관련 기사 {index}",
            "content": "AI 서버 수요와 한국 반도체 수출 증가 흐름을 다룬 기사입니다.",
            "language": "ko",
            "category": "economy",
            "cluster_score": max(0.1, 1.0 - index * 0.08),
            "vector_similarity": max(0.1, 1.0 - index * 0.08),
        }
        for index in range(1, article_count + 1)
    ]
    if articles:
        articles[0]["vector_similarity"] = 0.2
        articles[0]["cluster_score"] = 0.2
    if len(articles) > 1:
        articles[1]["vector_similarity"] = 0.98
        articles[1]["cluster_score"] = 0.95
    return NewsSummaryRequest(
        issue_id="issue-1",
        issue_type="ROOT",
        title="반도체 수출",
        keywords=["반도체", "수출"],
        country_code="KOR",
        country_name="대한민국",
        article_count=article_count,
        hot_score=90.0,
        articles=articles,
    )


def _candidate(
    article_id: str,
    title: str,
    confidence: float,
    cluster_score: float,
    vector_similarity: float,
) -> summarizer.RelevantArticleCandidate:
    return summarizer.RelevantArticleCandidate(
        article=summarizer.NewsSummaryArticlePayload(
            id=article_id,
            title=title,
            content=f"{title} 관련 본문입니다.",
            language="ko",
            category="society",
            cluster_score=cluster_score,
            vector_similarity=vector_similarity,
        ),
        confidence=confidence,
        connection_type="test",
        reason="test candidate",
    )


def _decision(
    article_id: str,
    decision: str,
    confidence: float = 0.9,
) -> dict[str, object]:
    return {
        "article_id": article_id,
        "decision": decision,
        "connection_type": "same_entity" if decision != "exclude" else "none",
        "confidence": confidence,
        "reason": "테스트 판별",
    }


def _summary_response() -> dict[str, object]:
    return _llm_response(
        {
            "summary_ko": SUMMARY_TEXT,
            "background_ko": BACKGROUND_TEXT,
        }
    )


def _llm_response(payload: dict[str, object]) -> dict[str, object]:
    return {
        "choices": [
            {
                "message": {
                    "content": json.dumps(payload, ensure_ascii=False),
                }
            }
        ]
    }
