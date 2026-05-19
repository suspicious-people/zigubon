from __future__ import annotations

import json
import re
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


def test_news_summary_prompt_version_is_bumped_for_compressed_summary_rules():
    assert summarizer.NEWS_SUMMARY_PROMPT_VERSION == "news-summary-v11"


def test_numeric_claim_guard_matches_fullwidth_japanese_and_usd_units():
    request_payload = _custom_request(
        [
            {
                "id": "article-1",
                "title": "日本の補助金と米国基金",
                "content": (
                    "日本では５００万円の補助と3万 엔 지원이 언급됐다. "
                    "米国の基金は$1.7Bで、制度は2028年まで 이어진다. "
                    "금리는 20％ 수준으로 소개됐다."
                ),
                "language": "ja",
                "category": "economy",
            }
        ]
    )

    generated_text = (
        "지원 규모는 500만 엔과 3만 엔으로 설명돼요. "
        "미국 기금은 17억 달러이고, 2028년까지 이어질 수 있어요. "
        "금리는 20% 수준으로 언급됐어요."
    )

    assert not summarizer._has_unsupported_numeric_claim(
        request_payload,
        generated_text,
    )


def test_numeric_claim_guard_matches_comma_separated_usd_amounts():
    request_payload = _custom_request(
        [
            {
                "id": "article-1",
                "title": "Fund size",
                "content": "The fund reached 1,700,000,000 dollars this year.",
                "language": "en",
                "category": "economy",
            }
        ]
    )

    assert not summarizer._has_unsupported_numeric_claim(
        request_payload,
        "기금 규모는 17억 달러로 집계됐어요.",
    )


def test_numeric_claim_guard_does_not_treat_bare_m_as_million_without_money_context():
    request_payload = _custom_request(
        [
            {
                "id": "article-1",
                "title": "Road project",
                "content": "Officials discussed a 5m road section near the station.",
                "language": "en",
                "category": "society",
            }
        ]
    )

    assert summarizer._has_unsupported_numeric_claim(
        request_payload,
        "도로 구간 예산은 500만 달러로 설명됐어요.",
    )


def test_numeric_claim_guard_still_rejects_numbers_missing_from_sources():
    request_payload = _custom_request(
        [
            {
                "id": "article-1",
                "title": "Trump fund",
                "content": "The fund was announced at $1.7B and runs through 2028.",
                "language": "en",
                "category": "politics",
            }
        ]
    )

    assert summarizer._has_unsupported_numeric_claim(
        request_payload,
        "지원 기금은 9억 달러이며 2030년까지 이어진다고 설명했어요.",
    )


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


def test_summary_prompt_includes_compressed_card_summary_rules():
    system_prompt = summarizer._build_system_prompt("ROOT")
    schema = summarizer._news_summary_response_schema()
    summary_description = schema["schema"]["properties"]["summary_ko"][
        "description"
    ]

    assert "summary_ko는 2~3문장으로 작성" in system_prompt
    assert "첫 문장은 35~45자 안팎" in system_prompt
    assert "핵심 사건이나 쟁점" in system_prompt
    assert "45~70자 안팎" in system_prompt
    assert "세부 배경 설명을 길게 넣지 마세요" in system_prompt
    assert "카드에서 빠르게 읽을 수 있는 짧은 요약" in system_prompt
    assert "기사 개수, 수집 상태, 요약 실패, 근거 부족" in system_prompt
    assert "입력에 없는 사실, 수치, 원인, 전망, 인물 평가" in system_prompt
    assert "첫 문장은 35~45자 안팎" in summary_description
    assert "45~70자 안팎" in summary_description


def test_summary_prompt_includes_keyword_quality_rules_and_hints():
    request_payload = _request()
    messages = summarizer._build_messages(
        request_payload,
        request_payload.articles[:1],
    )
    system_prompt = messages[0]["content"]
    user_payload = json.loads(messages[1]["content"])

    assert "keywords는 기사, 요약, keyword_hints에 근거한 한국어 핵심 검색어" in system_prompt
    assert "일반 단어만 단독으로 쓰지 마세요" in system_prompt
    assert user_payload["prompt_version"] == summarizer.NEWS_SUMMARY_PROMPT_VERSION
    assert "keyword_hints" in user_payload
    assert len(user_payload["keyword_hints"]) <= 10
    assert "반도체" in user_payload["keyword_hints"]
    assert "수출" in user_payload["keyword_hints"]


def test_summary_keywords_are_filtered_and_backfilled_from_article_hints():
    request_payload = NewsSummaryRequest(
        issue_id="issue-1",
        issue_type="ROOT",
        title="국민배당금 논란",
        keywords=["국민배당금", "초과세수"],
        country_code="KOR",
        country_name="대한민국",
        article_count=1,
        hot_score=80.0,
        articles=[
            {
                "id": "article-1",
                "title": "국민배당금 초과세수 논란에 김용범 정책실장 입장",
                "content": (
                    "김용범 정책실장은 국민배당금과 초과세수 쟁점을 설명했다. "
                    "AI 반도체 호황과 보수권 반발도 함께 언급됐다."
                ),
                "language": "ko",
                "category": "politics",
            }
        ],
    )
    summary_text = "국민배당금 논란이 초과세수 쟁점과 맞물려 커지고 있어요."
    background_text = "정책 재원 논의가 이어졌어요 - 배경\n김용범 정책실장 발언과 보수권 반발이 함께 다뤄졌어요."

    _, _, keywords = summarizer._parse_summary_json(
        json.dumps(
            {
                "summary_ko": summary_text,
                "background_ko": background_text,
                "keywords": [
                    "경제",
                    "Politics",
                    "외계 투자",
                    "국민배당금",
                    "김용범 정책실장",
                    "AI·반도체 호황",
                ],
            },
            ensure_ascii=False,
        ),
        request_payload,
    )

    assert "경제" not in keywords
    assert "Politics" not in keywords
    assert "외계 투자" not in keywords
    assert "국민배당금" in keywords
    assert "김용범 정책실장" in keywords
    assert "AI·반도체 호황" in keywords
    assert len(keywords) >= 3
    assert len(keywords) <= 7


def test_summary_keywords_drop_foreign_only_terms_even_when_articles_contain_them():
    request_payload = NewsSummaryRequest(
        issue_id="issue-1",
        issue_type="ROOT",
        title="국민배당금 논란",
        keywords=["국민배당금", "초과세수", "정책실장"],
        country_code="KOR",
        country_name="대한민국",
        article_count=1,
        hot_score=80.0,
        articles=[
            {
                "id": "article-1",
                "title": "국민배당금 초과세수 논란과 Politics 반응",
                "content": (
                    "Politics and foreign investment appeared in the article. "
                    "국민배당금, 초과세수, 정책실장 발언이 함께 다뤄졌다."
                ),
                "language": "ko",
                "category": "politics",
            }
        ],
    )

    _, _, keywords = summarizer._parse_summary_json(
        json.dumps(
            {
                "summary_ko": "국민배당금 논란이 초과세수 문제와 함께 커지고 있어요.",
                "background_ko": "재원 논의가 이어졌어요 - 배경\n정책실장 발언과 정치권 반응이 함께 다뤄졌어요.",
                "keywords": [
                    "Politics",
                    "foreign investment",
                    "국민배당금",
                    "초과세수",
                    "정책실장",
                ],
            },
            ensure_ascii=False,
        ),
        request_payload,
    )

    assert "Politics" not in keywords
    assert "foreign investment" not in keywords
    assert keywords[:3] == ["국민배당금", "초과세수", "정책실장"]


def test_summary_keywords_keep_at_least_three_when_llm_keywords_are_filtered():
    request_payload = NewsSummaryRequest(
        issue_id="issue-1",
        issue_type="ROOT",
        title="국민배당금 초과세수 정책실장 논란",
        keywords=[],
        country_code="KOR",
        country_name="대한민국",
        article_count=1,
        hot_score=80.0,
        articles=[
            {
                "id": "article-1",
                "title": "국민배당금 초과세수 정책실장 논란",
                "content": "국민배당금과 초과세수, 정책실장 발언이 핵심 쟁점으로 다뤄졌다.",
                "language": "ko",
                "category": "politics",
            }
        ],
    )

    _, _, keywords = summarizer._parse_summary_json(
        json.dumps(
            {
                "summary_ko": "국민배당금 논란이 초과세수 쟁점과 맞물려 커지고 있어요.",
                "background_ko": "재원 논의가 이어졌어요 - 배경\n정책실장 발언이 논란의 중심으로 다뤄졌어요.",
                "keywords": ["경제", "Politics", "외계 투자"],
            },
            ensure_ascii=False,
        ),
        request_payload,
    )

    assert len(keywords) >= 3
    assert "경제" not in keywords
    assert "Politics" not in keywords
    assert "외계 투자" not in keywords


def test_repair_prompt_preserves_compressed_summary_rules():
    messages = summarizer._build_repair_messages(
        _request(),
        raw_output="not-json",
        summary_text="",
        background_text="",
        reason="json_parse_failed",
    )
    system_prompt = messages[0]["content"]
    user_payload = json.loads(messages[1]["content"])

    assert user_payload["prompt_version"] == "news-summary-v11"
    assert "summary_ko는 2~3문장으로 정리" in system_prompt
    assert "첫 문장은 35~45자 안팎" in system_prompt
    assert "45~70자 안팎" in system_prompt
    assert "배경, 원인, 흐름 설명은 background_ko" in system_prompt
    assert "background_ko는 정확히 3개의 배경 블록" in system_prompt


def test_normal_summary_uses_one_llm_call_when_relevance_llm_is_disabled(
    monkeypatch,
):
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
    summary_calls = 0
    logged_messages: list[str] = []

    def fail_relevance_completion(*args, **kwargs):
        raise AssertionError("LLM relevance should stay disabled")

    def fake_summary_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        nonlocal summary_calls
        summary_calls += 1
        return _summary_response()

    monkeypatch.setattr(
        summarizer,
        "_request_article_relevance_completion",
        fail_relevance_completion,
    )
    monkeypatch.setattr(summarizer, "_request_chat_completion", fake_summary_completion)
    monkeypatch.setattr(
        summarizer.logger,
        "info",
        lambda message, *args: logged_messages.append(message % args),
    )

    result = summarize_news_issue(_request(), trace_id="test-normal-call-count")

    assert summary_calls == 1
    assert result.fallback_type == "NORMAL"
    metrics_log = "\n".join(logged_messages)
    assert "fallback_type=NORMAL" in metrics_log
    assert "llm_call_count=1" in metrics_log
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


def test_root_issue_with_single_candidate_uses_extractive_fallback_without_llm(
    monkeypatch,
):
    _enable_llm(monkeypatch)

    def fail_relevance_completion(*args, **kwargs):
        raise AssertionError("ROOT issue with one candidate should not run LLM relevance")

    def fail_summary_completion(*args, **kwargs):
        raise AssertionError("ROOT issue with one candidate should not run LLM summary")

    def fail_repair(*args, **kwargs):
        raise AssertionError("ROOT issue with one candidate should not run repair")

    monkeypatch.setattr(
        summarizer,
        "_request_article_relevance_completion",
        fail_relevance_completion,
    )
    monkeypatch.setattr(summarizer, "_request_chat_completion", fail_summary_completion)
    monkeypatch.setattr(summarizer, "_repair_generated_summary", fail_repair)

    result = summarize_news_issue(
        _request_with_articles(1),
        trace_id="test-root-single-candidate",
    )

    assert result.fallback_type == "EXTRACTIVE_FALLBACK"
    assert result.used_article_ids == ["article-1"]
    assert "empty_fallback" not in result.warnings
    _assert_three_stage_background(result.background_ko)
    assert "summary_candidate_below_llm_minimum" in result.warnings
    assert "extractive_fallback" in result.warnings


def test_extractive_fallback_prefers_content_and_keeps_background_displayable(
    monkeypatch,
):
    _enable_llm(monkeypatch)
    llm_call_count = {
        "relevance": 0,
        "summary": 0,
        "repair": 0,
    }

    def fail_relevance_completion(*args, **kwargs):
        llm_call_count["relevance"] += 1
        raise AssertionError("single ROOT fallback should not run LLM relevance")

    def fail_summary_completion(*args, **kwargs):
        llm_call_count["summary"] += 1
        raise AssertionError("single ROOT fallback should not run LLM summary")

    def fail_repair(*args, **kwargs):
        llm_call_count["repair"] += 1
        raise AssertionError("single ROOT fallback should not run repair")

    monkeypatch.setattr(
        summarizer,
        "_request_article_relevance_completion",
        fail_relevance_completion,
    )
    monkeypatch.setattr(summarizer, "_request_chat_completion", fail_summary_completion)
    monkeypatch.setattr(summarizer, "_repair_generated_summary", fail_repair)

    request_payload = _custom_request(
        [
            {
                "id": "article-1",
                "title": "반도체 수출 제목만 반복",
                "content": (
                    "AI 서버 수요가 늘면서 한국 반도체 수출이 증가했다. "
                    "AI 서버 수요가 늘면서 한국 반도체 수출이 증가했다. "
                    "기업 실적 전망도 함께 다뤄졌다."
                ),
                "language": "ko",
                "category": "economy",
            }
        ]
    )

    result = summarize_news_issue(
        request_payload,
        trace_id="test-fallback-content-first",
    )

    generated_text = f"{result.summary_ko}\n{result.background_ko}"
    assert result.fallback_type == "EXTRACTIVE_FALLBACK"
    assert "AI 서버 수요" in result.summary_ko
    assert "기업 실적 전망" in result.summary_ko
    assert result.summary_ko.count("AI 서버 수요") == 1
    assert "반도체 수출 제목만 반복" not in result.summary_ko
    assert not result.summary_ko.startswith("이 이슈는")
    assert "관련 기사에서는" not in result.summary_ko
    assert "현재는" not in result.summary_ko
    assert "주요 내용은" not in result.summary_ko
    assert 2 <= len(summarizer._split_sentences(result.summary_ko)) <= 3
    assert "요약할 수 없습니다" not in generated_text
    assert "정보가 부족" not in generated_text
    assert "다음과 같이" not in generated_text
    assert "원인입니다" not in generated_text
    assert "확정됐습니다" not in generated_text
    assert "반드시 이어질 전망입니다" not in generated_text
    assert "이어질 전망입니다" not in generated_text
    assert llm_call_count == {
        "relevance": 0,
        "summary": 0,
        "repair": 0,
    }
    _assert_three_stage_background(result.background_ko)


def test_extractive_fallback_avoids_raw_foreign_title_when_korean_content_exists(
    monkeypatch,
):
    _enable_llm(monkeypatch)

    def fail_relevance_completion(*args, **kwargs):
        raise AssertionError("single ROOT fallback should not run LLM relevance")

    def fail_summary_completion(*args, **kwargs):
        raise AssertionError("single ROOT fallback should not run LLM summary")

    monkeypatch.setattr(
        summarizer,
        "_request_article_relevance_completion",
        fail_relevance_completion,
    )
    monkeypatch.setattr(summarizer, "_request_chat_completion", fail_summary_completion)

    request_payload = _custom_request(
        [
            {
                "id": "article-1",
                "title": "Chip export update",
                "content": "AI 서버 수요가 늘면서 한국 반도체 수출이 증가했다.",
                "language": "en",
                "category": "economy",
            }
        ]
    )

    result = summarize_news_issue(
        request_payload,
        trace_id="test-fallback-foreign-title",
    )

    generated_text = f"{result.summary_ko}\n{result.background_ko}"
    assert result.fallback_type == "EXTRACTIVE_FALLBACK"
    assert "AI 서버 수요" in generated_text
    assert "Chip export update" not in generated_text
    assert not result.summary_ko.startswith("이 이슈는")
    assert "관련 기사에서는" not in result.summary_ko


def test_sub_issue_with_single_candidate_can_use_normal_llm_summary(monkeypatch):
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
                    _decision(article.id, "include") for article in prompt_articles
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

    result = summarize_news_issue(
        _request_with_articles(1, issue_type="SUB"),
        trace_id="test-sub-single-candidate",
    )

    assert summary_called is True
    assert result.fallback_type == "NORMAL"
    assert result.used_article_ids == ["article-1"]


def test_empty_fallback_only_when_no_source_candidates(monkeypatch):
    _enable_llm(monkeypatch)
    llm_call_count = {
        "relevance": 0,
        "summary": 0,
        "repair": 0,
    }
    logged_messages: list[str] = []

    def fail_relevance_completion(*args, **kwargs):
        llm_call_count["relevance"] += 1
        raise AssertionError("empty source candidates should not run LLM relevance")

    def fail_summary_completion(*args, **kwargs):
        llm_call_count["summary"] += 1
        raise AssertionError("empty source candidates should not run LLM summary")

    def fail_repair(*args, **kwargs):
        llm_call_count["repair"] += 1
        raise AssertionError("empty source candidates should not run repair")

    monkeypatch.setattr(
        summarizer,
        "_request_article_relevance_completion",
        fail_relevance_completion,
    )
    monkeypatch.setattr(summarizer, "_request_chat_completion", fail_summary_completion)
    monkeypatch.setattr(summarizer, "_repair_generated_summary", fail_repair)
    monkeypatch.setattr(
        summarizer.logger,
        "info",
        lambda message, *args: logged_messages.append(message % args),
    )

    result = summarize_news_issue(
        _request_with_articles(0),
        trace_id="test-empty-candidates",
    )

    assert llm_call_count == {
        "relevance": 0,
        "summary": 0,
        "repair": 0,
    }
    assert result.fallback_type == "EMPTY_FALLBACK"
    assert result.used_article_ids == []
    assert "empty_fallback" in result.warnings
    assert "extractive_fallback" not in result.warnings
    metrics_log = "\n".join(logged_messages)
    assert "fallback_type=EMPTY_FALLBACK" in metrics_log
    assert "llm_call_count=0" in metrics_log
    assert "repair_call_count=0" in metrics_log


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


def test_repair_path_uses_at_most_two_llm_calls_when_relevance_llm_is_disabled(
    monkeypatch,
):
    monkeypatch.setattr(
        summarizer,
        "settings",
        replace(
            summarizer.settings,
            llm_provider="openai",
            gms_key="test-key",
            news_summary_relevance_llm_enabled=False,
            openai_news_summary_repair_max_attempts=1,
        ),
    )
    call_count = {
        "summary": 0,
        "repair": 0,
    }
    logged_messages: list[str] = []

    def fail_relevance_completion(*args, **kwargs):
        raise AssertionError("LLM relevance should stay disabled")

    def fake_summary_completion(
        request_payload: NewsSummaryRequest,
        prompt_articles: list[summarizer.NewsSummaryArticlePayload],
        trace_id: str | None = None,
    ) -> dict[str, object]:
        call_count["summary"] += 1
        return _llm_response("not-json")

    def fake_repair_completion(
        request_payload: NewsSummaryRequest,
        raw_output: str,
        summary_text: str,
        background_text: str,
        reason: str,
        trace_id: str | None = None,
    ) -> dict[str, object]:
        call_count["repair"] += 1
        return _summary_response()

    monkeypatch.setattr(
        summarizer,
        "_request_article_relevance_completion",
        fail_relevance_completion,
    )
    monkeypatch.setattr(summarizer, "_request_chat_completion", fake_summary_completion)
    monkeypatch.setattr(
        summarizer,
        "_request_repair_completion",
        fake_repair_completion,
    )
    monkeypatch.setattr(
        summarizer.logger,
        "info",
        lambda message, *args: logged_messages.append(message % args),
    )

    result = summarize_news_issue(_request(), trace_id="test-repair-call-count")

    assert call_count == {
        "summary": 1,
        "repair": 1,
    }
    assert result.fallback_type == "NORMAL"
    assert "repair_succeeded" in result.warnings
    metrics_log = "\n".join(logged_messages)
    assert "fallback_type=NORMAL" in metrics_log
    assert "llm_call_count=2" in metrics_log
    assert "repair_call_count=1" in metrics_log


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
            news_summary_vector_selection_enabled=False,
            news_summary_vector_expansion_enabled=False,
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


def _request_with_articles(
    article_count: int,
    issue_type: summarizer.IssueType = "ROOT",
) -> NewsSummaryRequest:
    return NewsSummaryRequest(
        issue_id="issue-1",
        issue_type=issue_type,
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


def _custom_request(
    articles: list[dict[str, object]],
    issue_type: summarizer.IssueType = "ROOT",
) -> NewsSummaryRequest:
    return NewsSummaryRequest(
        issue_id="issue-1",
        issue_type=issue_type,
        title="반도체 수출",
        keywords=["반도체", "수출"],
        country_code="KOR",
        country_name="대한민국",
        article_count=len(articles),
        hot_score=90.0,
        articles=articles,
    )


def _assert_three_stage_background(background_ko: str) -> None:
    blocks = background_ko.split("\n\n")
    assert len(blocks) == 3

    for block, expected_stage in zip(blocks, ["배경", "전개", "현재 상황"]):
        lines = block.splitlines()
        assert len(lines) == 2
        header, body = lines
        match = re.match(r"^(.+?) - (배경|전개|현재 상황)$", header)
        assert match is not None
        assert match.group(1).strip() not in {"배경", "전개", "현재 상황"}
        assert match.group(2) == expected_stage
        assert body.strip()
        assert 1 <= len(summarizer._split_sentences(body)) <= 2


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
