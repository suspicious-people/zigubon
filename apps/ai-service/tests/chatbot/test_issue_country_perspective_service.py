from types import SimpleNamespace

from app.chatbot import issue_country_perspective_service as service
from app.chatbot.issue_country_perspective_service import (
    IssueCountryPerspectiveAnswerSection,
    IssueCountryPerspectiveAnswerSource,
    IssueCountryPerspectiveRequest,
    IssuePerspectiveCountry,
    _PerspectiveSummary,
    _SearchAttemptSummary,
    _build_messages,
    _build_query_generation_messages,
    _build_no_evidence_response,
    _build_search_queries,
    _filter_country_perspective_results,
    _is_low_confidence_country_perspective_answer,
    _search_brave,
    _search_locale_for_country,
    _translate_source_titles_to_ko,
    answer_issue_country_perspective,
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


def test_build_fallback_search_queries_adds_target_country_aliases(monkeypatch):
    request = IssueCountryPerspectiveRequest(
        countryCode="KOR",
        issueId="issue-1",
        issueTitle="홈플러스-메리츠 대출",
        issueSummary="브릿지론과 연대보증을 둘러싼 금융 리스크입니다.",
        targetCountry=IssuePerspectiveCountry(code="CHN", name="중국"),
    )

    def fail_query_generation(*_args, **_kwargs):
        raise service.IssueCountryPerspectiveServiceError("query failed")

    monkeypatch.setattr(service, "_generate_search_queries_with_llm", fail_query_generation)

    queries = _build_search_queries(request)

    assert any("中国" in query for query in queries)
    assert not any("媒体 影响 分析" in query for query in queries)


def test_query_generation_prompt_requests_target_language_queries():
    request = IssueCountryPerspectiveRequest(
        countryCode="KOR",
        issueId="issue-1",
        issueTitle="홈플러스-메리츠 대출",
        issueSummary="브릿지론과 연대보증을 둘러싼 금융 리스크입니다.",
        targetCountry=IssuePerspectiveCountry(code="CHN", name="중국"),
    )

    messages = _build_query_generation_messages(request)
    system_prompt = messages[0]["content"]
    user_prompt = messages[1]["content"]

    assert "target search language as the primary query language" in system_prompt
    assert "Do not output Korean queries" in system_prompt
    assert "Simplified Chinese" in user_prompt
    assert "zh-hans" in user_prompt
    assert "targetCountrySearchAliases" in user_prompt
    assert "中国" in user_prompt


def test_build_messages_requests_scannable_answer_format():
    request = IssueCountryPerspectiveRequest(
        countryCode="JPN",
        issueId="issue-1",
        issueTitle="일본, 영국에 아비간 제공",
        targetCountry=IssuePerspectiveCountry(code="GBR", name="영국"),
    )

    messages = _build_messages(request, [])
    system_prompt = messages[0]["content"]

    assert "answerSections" in system_prompt
    assert "CONCLUSION" in system_prompt
    assert "EVIDENCE" in system_prompt
    assert "CAUTION" in system_prompt
    assert "1 short sentence" in system_prompt
    assert "preparedness" in system_prompt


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


def test_filter_country_perspective_results_accepts_new_country_signal():
    request = IssueCountryPerspectiveRequest(
        countryCode="JPN",
        issueId="issue-1",
        issueTitle="일본 추가경정예산 검토",
        issueSummary="일본 정부가 예산을 검토하고 있습니다.",
        targetCountry=IssuePerspectiveCountry(code="CHL", name="칠레"),
    )
    source = IssueCountryPerspectiveAnswerSource(
        title="Chile analysts watch Japan's supplementary budget debate",
        url="https://example.cl/japan-budget",
        sourceName="example.cl",
        description="Chilean economists discuss the fiscal implications.",
    )

    assert _filter_country_perspective_results(request, [source]) == [source]


def test_translate_source_titles_to_ko_adds_translated_title(monkeypatch):
    source = IssueCountryPerspectiveAnswerSource(
        title="中国媒体关注韩国供应链风险",
        url="https://example.cn/supply-chain",
        sourceName="example.cn",
    )

    captured_items = []

    def fake_translate_titles(items):
        captured_items.extend(items)
        return {0: "중국 매체, 한국 공급망 리스크에 주목"}

    monkeypatch.setattr(service, "translate_titles_to_ko", fake_translate_titles)

    translated_sources = _translate_source_titles_to_ko(
        [source],
        IssuePerspectiveCountry(code="CHN", name="중국"),
    )

    assert translated_sources[0].title == "中国媒体关注韩国供应链风险"
    assert translated_sources[0].translatedTitle == "중국 매체, 한국 공급망 리스크에 주목"
    assert captured_items[0].language == "zh-hans"


def test_build_no_evidence_response_includes_search_counts():
    request = IssueCountryPerspectiveRequest(
        countryCode="COD",
        issueId="issue-1",
        issueTitle="에볼라 바이러스 확산 비상",
        targetCountry=IssuePerspectiveCountry(code="BHS", name="바하마"),
    )

    response = _build_no_evidence_response(
        request,
        search_summary=_SearchAttemptSummary(
            query_count=5,
            reviewed_result_count=30,
            rejected_result_count=30,
        ),
    )

    assert "검색어 5개" in response.answerText
    assert "외부 기사 30건" in response.answerText
    assert "30건은 제목, 요약, 출처" in response.answerText
    assert "아직 확인 근거가 부족해요" in response.answerText
    assert "정리하기 어렵습니다" in response.answerText
    assert "추정하지 않겠습니다" not in response.answerText


def test_low_confidence_answer_detector_catches_speculative_answer():
    answer = (
        "칠레의 관점에 대해 현재 제공된 자료의 직접적인 인용은 제한적입니다. "
        "다만 칠레도 국제 협력을 강조하는 방향으로 보고 있을 가능성이 있습니다."
    )

    assert _is_low_confidence_country_perspective_answer(answer, source_count=1)
    assert not _is_low_confidence_country_perspective_answer(answer, source_count=2)


def test_answer_issue_country_perspective_replaces_speculative_answer(monkeypatch):
    request = IssueCountryPerspectiveRequest(
        countryCode="COD",
        issueId="issue-1",
        issueTitle="에볼라 바이러스 확산 비상",
        targetCountry=IssuePerspectiveCountry(code="CHL", name="칠레"),
    )
    source = IssueCountryPerspectiveAnswerSource(
        title="Chile global health diplomacy",
        url="https://example.cl/global-health",
        sourceName="example.cl",
        description="Chile and international health cooperation.",
    )

    monkeypatch.setattr(
        service,
        "_build_search_queries",
        lambda *_args, **_kwargs: ["Chile Ebola reaction"],
    )
    monkeypatch.setattr(
        service,
        "_search_brave_with_fallbacks",
        lambda *_args, **_kwargs: (
            "Chile Ebola reaction",
            [source],
            _SearchAttemptSummary(
                query_count=1,
                reviewed_result_count=6,
                rejected_result_count=5,
            ),
        ),
    )
    monkeypatch.setattr(
        service,
        "_summarize_with_llm",
        lambda *_args, **_kwargs: _PerspectiveSummary(
            answer_text=(
                "칠레의 관점에 대해 현재 제공된 자료의 직접적인 인용은 제한적입니다. "
                "다만 국제 협력을 강조했을 가능성이 있습니다."
            ),
            answer_sections=[
                IssueCountryPerspectiveAnswerSection(
                    kind="CONCLUSION",
                    label="결론",
                    content="칠레의 직접 반응은 제한적입니다.",
                )
            ],
            used_source_indexes=[],
        ),
    )

    response = answer_issue_country_perspective(request)

    assert response.sources == []
    assert "아직 확인 근거가 부족해요" in response.answerText
    assert "가능성이 있습니다" not in response.answerText


def test_search_locale_omits_unsupported_brave_country():
    locale = _search_locale_for_country(IssuePerspectiveCountry(code="IRN", name="이란"))

    assert locale == {"country": None, "search_lang": "en"}


def test_search_locale_uses_brave_japanese_language_code():
    locale = _search_locale_for_country(IssuePerspectiveCountry(code="JPN", name="일본"))

    assert locale == {"country": "JP", "search_lang": "jp"}


def test_search_locale_supports_new_perspective_country():
    locale = _search_locale_for_country(IssuePerspectiveCountry(code="CHL", name="칠레"))

    assert locale == {"country": "CL", "search_lang": "es"}


def test_search_locale_falls_back_from_unsupported_language(monkeypatch):
    monkeypatch.setattr(
        service,
        "BRAVE_SEARCH_SUPPORTED_LANGUAGES",
        {"en"},
    )

    locale = _search_locale_for_country(IssuePerspectiveCountry(code="JPN", name="일본"))

    assert locale == {"country": "JP", "search_lang": "en"}


def test_search_brave_omits_unsupported_country_param(monkeypatch):
    captured: dict[str, object] = {}

    class FakeResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {"web": {"results": []}}

    class FakeClient:
        def __init__(self, *args, **kwargs):
            return None

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return None

        def get(self, url, params, headers):
            captured["url"] = url
            captured["params"] = params
            captured["headers"] = headers
            return FakeResponse()

    monkeypatch.setattr(
        service,
        "settings",
        SimpleNamespace(
            brave_search_api_key="test-key",
            brave_search_timeout_seconds=1,
            brave_search_url="https://example.test/search",
            issue_country_perspective_max_results=6,
        ),
    )
    monkeypatch.setattr(service.httpx, "Client", FakeClient)

    request = IssueCountryPerspectiveRequest(
        countryCode="USA",
        issueId="issue-1",
        issueTitle="트럼프 대 이란 전략",
        targetCountry=IssuePerspectiveCountry(code="IRN", name="이란"),
    )

    _search_brave("Iran reaction to Trump strategy", request)

    assert "country" not in captured["params"]
    assert captured["params"]["search_lang"] == "en"
