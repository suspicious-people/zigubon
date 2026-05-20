from types import SimpleNamespace

from app.personalization import recommendation_reason_service as service
from app.personalization.personalized_summary_service import (
    PersonalizedPersona,
    PersonalizedUserProfile,
    SelectedOption,
)
from app.personalization.recommendation_reason_service import (
    RecommendationReasonIssue,
    RecommendationReasonItem,
    RecommendationReasonRequest,
    RecommendationReasonResponse,
    generate_recommendation_reasons,
)


def test_stub_recommendation_reason_mentions_matching_interest(monkeypatch):
    monkeypatch.setattr(service, "settings", SimpleNamespace(llm_provider="stub"))

    response = generate_recommendation_reasons(
        RecommendationReasonRequest(
            persona=PersonalizedPersona(
                persona_id="persona-1",
                name="개발 취준",
                perspective_type="PERSON",
                explanation_level="GENERAL",
                person_profile=PersonalizedUserProfile(
                    career_status=SelectedOption(
                        code="JOB_SEEKER",
                        label="취업준비생",
                    ),
                    roles=[SelectedOption(code="DEV", label="개발")],
                    industries=[],
                    interest_topics=[],
                    asset_topics=[],
                ),
            ),
            issues=[
                RecommendationReasonIssue(
                    issue_id="issue-1",
                    title_ko="AI 반도체 채용 확대",
                    summary_ko="AI 반도체 분야 채용과 투자가 늘고 있습니다.",
                    category="기술",
                    matched_label="개발",
                )
            ],
        )
    )

    assert response.reasons[0].issue_id == "issue-1"
    assert "개발" in response.reasons[0].recommendation_reason
    assert "stub_provider" in response.warnings


def test_llm_recommendation_reasons_keep_requested_issue_order(monkeypatch):
    monkeypatch.setattr(
        service,
        "settings",
        SimpleNamespace(
            llm_provider="openai",
            gms_key="test-key",
            openai_explanation_model="gpt-5-mini",
        ),
    )

    def fake_request_chat_completion(request_payload, trace_id=None):
        return {
            "choices": [
                {
                    "message": {
                        "content": (
                            '{"reasons":['
                            '{"issue_id":"issue-2","recommendation_reason":"반도체 산업 관심과 공급망 리스크가 이어져 확인해볼 만해 추천했어요."},'
                            '{"issue_id":"issue-1","recommendation_reason":"개발 직무 관심과 AI 인프라 흐름이 맞닿아 추천했어요."}'
                            "]}"
                        )
                    }
                }
            ]
        }

    monkeypatch.setattr(
        service,
        "_request_chat_completion",
        fake_request_chat_completion,
    )

    response = generate_recommendation_reasons(
        RecommendationReasonRequest(
            persona=PersonalizedPersona(
                persona_id="persona-1",
                name="개발 취준",
                perspective_type="PERSON",
                explanation_level="GENERAL",
                person_profile=PersonalizedUserProfile(
                    career_status=SelectedOption(
                        code="JOB_SEEKER",
                        label="취업준비생",
                    ),
                    roles=[SelectedOption(code="DEV", label="개발")],
                    industries=[SelectedOption(code="SEMICONDUCTOR", label="반도체")],
                    interest_topics=[],
                    asset_topics=[],
                ),
            ),
            issues=[
                RecommendationReasonIssue(
                    issue_id="issue-1",
                    title_ko="AI 인프라 투자 확대",
                ),
                RecommendationReasonIssue(
                    issue_id="issue-2",
                    title_ko="반도체 공급망 재편",
                ),
            ],
        )
    )

    assert response == RecommendationReasonResponse(
        reasons=[
            RecommendationReasonItem(
                issue_id="issue-1",
                recommendation_reason="개발 직무 관심과 AI 인프라 흐름이 맞닿아 추천했어요.",
            ),
            RecommendationReasonItem(
                issue_id="issue-2",
                recommendation_reason="반도체 산업 관심과 공급망 리스크가 이어져 확인해볼 만해 추천했어요.",
            ),
        ],
        prompt_version="recommendation-reason-v2",
        model="gpt-5-mini",
        source="llm-recommendation-reason-v2",
        warnings=[],
    )
