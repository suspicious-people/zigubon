from app.chatbot import issue_country_perspective_service as service
from app.chatbot.issue_country_perspective_service import (
    IssueCountryPerspectiveAnswerSource,
    IssueCountryPerspectiveRequest,
    IssuePerspectiveCountry,
    _build_search_queries,
    _filter_country_perspective_results,
)


def test_build_search_queries_uses_llm_generated_queries(monkeypatch):
    request = IssueCountryPerspectiveRequest(
        countryCode="KOR",
        issueId="issue-1",
        issueTitle="개인 빚투 늘어 삼성전자 투자",
        issueSummary="개인투자자의 삼성전자 매수가 늘고 있습니다.",
        targetCountry=IssuePerspectiveCountry(code="USA", name="미국"),
    )

    monkeypatch.setattr(
        service,
        "_generate_search_queries_with_llm",
        lambda *_args, **_kwargs: [
            "Samsung Electronics US semiconductor supply chain",
            "Samsung retail investors margin debt Korea stock market",
            "Samsung Electronics CHIPS Act Texas fab investment",
        ],
    )

    assert _build_search_queries(request) == [
        "Samsung Electronics US semiconductor supply chain",
        "Samsung retail investors margin debt Korea stock market",
        "Samsung Electronics CHIPS Act Texas fab investment",
    ]


def test_build_search_queries_falls_back_without_issue_specific_hardcoding(monkeypatch):
    request = IssueCountryPerspectiveRequest(
        countryCode="KOR",
        issueId="issue-1",
        issueTitle="개인 빚투 늘어 삼성전자 투자",
        issueSummary="개인투자자의 삼성전자 매수가 늘고 있습니다.",
        targetCountry=IssuePerspectiveCountry(code="USA", name="미국"),
    )

    def fail_query_generation(*_args, **_kwargs):
        raise service.IssueCountryPerspectiveServiceError("query failed")

    monkeypatch.setattr(service, "_generate_search_queries_with_llm", fail_query_generation)

    queries = _build_search_queries(request)
    joined = "\n".join(queries)

    assert "개인 빚투 늘어 삼성전자 투자" in joined
    assert "미국" in joined
    assert "Samsung Electronics" not in joined
    assert "CHIPS Act" not in joined


def test_filter_country_perspective_results_rejects_generic_issue_sources():
    request = IssueCountryPerspectiveRequest(
        countryCode="SAU",
        issueId="issue-1",
        issueTitle="알힐랄 신임 단장, 감독 유지 이유 공개",
        issueSummary="알힐랄 단장이 감독 유지 이유를 설명했습니다.",
        targetCountry=IssuePerspectiveCountry(code="USA", name="미국"),
    )

    filtered = _filter_country_perspective_results(
        request,
        [
            IssueCountryPerspectiveAnswerSource(
                title="Fahad bin Nafel steps down as Al Hilal president",
                url="https://saudigazette.com.sa/article/example",
                sourceName="saudigazette.com.sa",
                description="Latest News from Saudi Arabia and the World",
            ),
            IssueCountryPerspectiveAnswerSource(
                title="Al Hilal Coaching Staff List",
                url="https://www.worldfootball.net/teams/al-hilal/9/",
                sourceName="worldfootball.net",
                description="Coaching staff and team history",
            ),
        ],
    )

    assert filtered == []


def test_filter_country_perspective_results_accepts_target_country_signal():
    request = IssueCountryPerspectiveRequest(
        countryCode="KOR",
        issueId="issue-1",
        issueTitle="개인 빚투 늘어 삼성전자 투자",
        issueSummary="개인투자자의 삼성전자 매수가 늘고 있습니다.",
        targetCountry=IssuePerspectiveCountry(code="USA", name="미국"),
    )
    source = IssueCountryPerspectiveAnswerSource(
        title="US investors watch Samsung Electronics supply chain risk",
        url="https://example.com/us-samsung",
        sourceName="example.com",
        description="American analysts discuss Korean chip supply chains.",
    )

    assert _filter_country_perspective_results(request, [source]) == [source]
