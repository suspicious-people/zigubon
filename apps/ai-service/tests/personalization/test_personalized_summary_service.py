from types import SimpleNamespace

from app.personalization import personalized_summary_service as service
from app.personalization.personalized_summary_service import (
    PersonalizedCompanyProfile,
    PersonalizedIssuePayload,
    PersonalizedPersona,
    PersonalizedSummaryRequest,
    generate_personalized_summary,
)


def test_company_stub_returns_weak_relevance_message_for_unrelated_issue(monkeypatch):
    monkeypatch.setattr(service, "settings", SimpleNamespace(llm_provider="stub"))

    response = generate_personalized_summary(
        PersonalizedSummaryRequest(
            issue=PersonalizedIssuePayload(
                issue_id="issue-1",
                title_ko="알힐랄 신임 단장, 감독 유지 이유 공개",
                summary_ko="사우디 축구단 알힐랄의 신임 단장이 감독 유지 이유를 설명했습니다.",
                background_ko="축구 구단 운영과 감독 선임 관련 이슈입니다.",
            ),
            persona=PersonalizedPersona(
                persona_id="persona-1",
                name="삼성전자",
                perspective_type="COMPANY",
                explanation_level="GENERAL",
                company_profile=PersonalizedCompanyProfile(
                    company_context="삼성전자는 반도체, 모바일, 가전 등 제조와 IT 사업을 운영합니다."
                ),
            ),
        )
    )

    assert "직접 연결할 만한 근거가 부족" in response.content
    assert "비용 구조" not in response.content


def test_company_stub_keeps_company_impact_for_related_issue(monkeypatch):
    monkeypatch.setattr(service, "settings", SimpleNamespace(llm_provider="stub"))

    response = generate_personalized_summary(
        PersonalizedSummaryRequest(
            issue=PersonalizedIssuePayload(
                issue_id="issue-1",
                title_ko="개인 빚투 늘어 삼성전자 투자",
                summary_ko="개인 투자자들이 대거 빚을 내 삼성전자에 투자하는 흐름이 커졌습니다.",
                background_ko="주가 변동성과 주주환원 커뮤니케이션이 함께 주목됩니다.",
            ),
            persona=PersonalizedPersona(
                persona_id="persona-1",
                name="삼성전자",
                perspective_type="COMPANY",
                explanation_level="GENERAL",
                company_profile=PersonalizedCompanyProfile(
                    company_context="삼성전자는 반도체, 모바일, 가전 등 제조와 IT 사업을 운영합니다."
                ),
            ),
        )
    )

    assert "비용 구조" in response.content
    assert "직접 연결할 만한 근거가 부족" not in response.content
