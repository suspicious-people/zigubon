from types import SimpleNamespace

from app.personas import company_context_draft_service as service
from app.personas.company_context_draft_service import (
    CompanyContextDraftRequest,
    CompanySearchResult,
    SOURCE_TYPE_IR,
    SOURCE_TYPE_NEWS,
    SOURCE_TYPE_OFFICIAL,
    _build_search_queries,
    _classify_source,
    _extract_heuristic_context,
    _rank_and_dedupe_results,
    generate_company_context_draft,
)


def test_build_search_queries_include_official_and_ir_queries():
    queries = _build_search_queries("카카오")
    joined = "\n".join(queries)

    assert "카카오" in joined
    assert "공식 홈페이지" in joined
    assert "IR" in joined
    assert "사업보고서" in joined


def test_build_search_queries_include_hl_mando_aliases():
    queries = _build_search_queries("HL만도")
    joined = "\n".join(queries).lower()

    assert "hl만도" in joined
    assert "hl 만도" in joined


def test_build_search_queries_quote_company_name_for_exact_search():
    queries = _build_search_queries("삼성전자")
    joined = "\n".join(queries)

    assert '"삼성전자" 회사 소개 사업 고객 리스크' in joined
    assert '"삼성전자" IR 사업보고서 annual report investor relations' in joined


def test_classify_source_prioritizes_official_ir_and_news():
    assert (
        _classify_source(
            "카카오",
            "카카오 공식 회사소개",
            "https://www.kakaocorp.com/page/detail/company",
            "카카오 공식 홈페이지",
        )
        == SOURCE_TYPE_OFFICIAL
    )
    assert (
        _classify_source(
            "카카오",
            "카카오 2025 사업보고서",
            "https://dart.fss.or.kr/dsaf001/main.do",
            "annual report",
        )
        == SOURCE_TYPE_IR
    )
    assert (
        _classify_source(
            "카카오",
            "카카오 AI 서비스 경쟁 보도",
            "https://www.reuters.com/technology/example",
            "news",
        )
        == SOURCE_TYPE_NEWS
    )
    assert (
        _classify_source(
            "삼성전자",
            "Samsung Electronics Investor Relations",
            "https://www.samsung.com/global/ir/",
            "삼성전자 annual report",
        )
        == SOURCE_TYPE_IR
    )


def test_rank_results_dedupes_and_prefers_trusted_sources(monkeypatch):
    monkeypatch.setattr(
        service,
        "settings",
        SimpleNamespace(company_context_draft_max_results=3),
    )
    results = [
        CompanySearchResult(
            title="일반 블로그",
            url="https://example.com/kakao",
            description="카카오 소개",
            sourceType="GENERAL",
            score=10,
        ),
        CompanySearchResult(
            title="카카오 공식 회사소개",
            url="https://www.kakaocorp.com/page/detail/company",
            description="카카오 공식 홈페이지",
            sourceType=SOURCE_TYPE_OFFICIAL,
            score=50,
        ),
        CompanySearchResult(
            title="카카오 공식 회사소개 복제",
            url="https://www.kakaocorp.com/page/detail/company",
            description="중복",
            sourceType=SOURCE_TYPE_OFFICIAL,
            score=50,
        ),
    ]

    ranked = _rank_and_dedupe_results("카카오", results)

    assert [item.url for item in ranked] == [
        "https://www.kakaocorp.com/page/detail/company",
        "https://example.com/kakao",
    ]


def test_rank_results_filters_generic_business_documents_for_hl_mando(monkeypatch):
    monkeypatch.setattr(
        service,
        "settings",
        SimpleNamespace(company_context_draft_max_results=5),
    )
    results = [
        CompanySearchResult(
            title="Features and Types of Business Models",
            url="https://prepnuggets.com/cfa-level-1-study-notes/corporate-issuers-study-notes/business-models-and-risks/",
            description="Business model overview",
            sourceType="OFFICIAL",
            score=50,
        ),
        CompanySearchResult(
            title="HL Mando 공식 웹사이트",
            url="https://www.hlmando.com/ko/main.do",
            description="HL만도 공식 홈페이지",
            sourceType=SOURCE_TYPE_OFFICIAL,
            score=50,
        ),
    ]

    ranked = _rank_and_dedupe_results("HL만도", results)

    assert [item.url for item in ranked] == ["https://www.hlmando.com/ko/main.do"]


def test_rank_results_filters_samsung_related_company_and_consumer_noise(monkeypatch):
    monkeypatch.setattr(
        service,
        "settings",
        SimpleNamespace(company_context_draft_max_results=5),
    )
    results = [
        CompanySearchResult(
            title="삼성전자서비스 센터 찾기",
            url="https://www.samsungsvc.co.kr/",
            description="삼성전자서비스 고객지원 서비스센터 안내",
            sourceType="GENERAL",
            score=10,
        ),
        CompanySearchResult(
            title="Samsung 대한민국 고객지원",
            url="https://www.samsung.com/sec/support/",
            description="갤럭시 제품 매뉴얼 다운로드",
            sourceType=SOURCE_TYPE_OFFICIAL,
            score=50,
        ),
        CompanySearchResult(
            title="삼성전자 회사소개",
            url="https://www.samsung.com/sec/about-us/company-info/",
            description="삼성전자는 DX와 DS 등 주요 사업을 운영합니다.",
            sourceType=SOURCE_TYPE_OFFICIAL,
            score=50,
        ),
        CompanySearchResult(
            title="Samsung Electronics Investor Relations",
            url="https://www.samsung.com/global/ir/",
            description="annual report and investor relations",
            sourceType=SOURCE_TYPE_IR,
            score=40,
        ),
    ]

    ranked = _rank_and_dedupe_results("삼성전자", results)

    assert [item.url for item in ranked] == [
        "https://www.samsung.com/sec/about-us/company-info/",
        "https://www.samsung.com/global/ir/",
    ]


def test_generate_company_context_draft_returns_fallback_without_brave_key(monkeypatch):
    monkeypatch.setattr(
        service,
        "settings",
        SimpleNamespace(brave_search_api_key="", company_context_draft_max_results=8),
    )

    response = generate_company_context_draft(
        CompanyContextDraftRequest(companyName="카카오")
    )

    assert response.companyName == "카카오"
    assert response.suggestedPersonaName == "카카오 관점"
    assert response.sources == []
    assert response.warnings
    assert "직접 검토" in response.companyContext


def test_generate_company_context_draft_uses_heuristic_when_llm_unavailable(monkeypatch):
    fake_settings = SimpleNamespace(
        brave_search_api_key="test-key",
        company_context_draft_max_results=4,
    )
    monkeypatch.setattr(service, "settings", fake_settings)
    monkeypatch.setattr(
        service,
        "_search_brave",
        lambda *_args, **_kwargs: [
            CompanySearchResult(
                title="카카오 공식 회사소개",
                url="https://www.kakaocorp.com/page/detail/company",
                description="카카오는 플랫폼과 콘텐츠 서비스를 운영합니다.",
                sourceType=SOURCE_TYPE_OFFICIAL,
                score=50,
            )
        ],
    )
    monkeypatch.setattr(
        service,
        "_summarize_with_llm",
        lambda *_args, **_kwargs: (_ for _ in ()).throw(
            service.CompanyContextDraftServiceError("no llm")
        ),
    )

    response = generate_company_context_draft(
        CompanyContextDraftRequest(companyName="카카오")
    )

    assert response.sources[0].sourceType == SOURCE_TYPE_OFFICIAL
    assert "플랫폼" in response.extractedContext.industries
    assert any("LLM" in warning for warning in response.warnings)


def test_extract_heuristic_context_detects_game_company_keywords():
    context = _extract_heuristic_context(
        [
            CompanySearchResult(
                title="크래프톤 게임 개발사 신작 출시",
                url="https://example.com/krafton",
                description=(
                    "모바일게임과 라이브 서비스를 운영하며 게이머와 스트리머 커뮤니티를 "
                    "대상으로 확률형 아이템 규제와 게임 서버 장애에 대응합니다."
                ),
                sourceType=SOURCE_TYPE_NEWS,
                score=30,
            )
        ]
    )

    assert "게임" in context.industries
    assert "게임 개발/퍼블리싱" in context.businessModel
    assert "라이브 서비스 운영" in context.businessModel
    assert "게이머/플레이어" in context.customers
    assert "크리에이터/스트리머" in context.customers
    assert "확률형 아이템/게임 규제" in context.sensitiveIssues
    assert "라이브 서비스 장애 리스크" in context.businessRisks
    assert "신작 출시" in context.opportunities
