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
