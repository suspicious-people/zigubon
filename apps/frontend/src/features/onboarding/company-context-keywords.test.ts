import { describe, expect, it } from "vitest";
import {
  hasCompanyKeywords,
  mapCompanyFeatureTextToKeywords,
  normalizeCompanyExtractedContext,
  toCompanyKeywordSelections,
} from "@/features/onboarding/company-context-keywords";

describe("company-context-keywords", () => {
  it("maps free-form company features to keyword groups", () => {
    const keywords = mapCompanyFeatureTextToKeywords(
      "기업 고객을 위한 AI 데이터 분석 플랫폼을 개발하고 개인정보 보호와 보안이 중요합니다.",
    );

    expect(keywords.industries).toContain("AI/데이터");
    expect(keywords.businessModel).toContain("플랫폼 운영");
    expect(keywords.customers).toContain("기업 고객");
    expect(keywords.sensitiveIssues).toContain("개인정보 보호");
    expect(keywords.businessRisks).toContain("보안 사고 리스크");
    expect(keywords.opportunities).toContain("AI/자동화 활용");
  });

  it("maps game company features to game-specific keyword groups", () => {
    const keywords = mapCompanyFeatureTextToKeywords(
      "게임사는 모바일게임을 개발하고 퍼블리싱하며 게이머와 스트리머를 대상으로 라이브 서비스와 신작 출시를 운영합니다. 확률형 아이템 규제와 게임 서버 장애 대응이 중요합니다.",
    );

    expect(keywords.industries).toContain("게임");
    expect(keywords.businessModel).toEqual(
      expect.arrayContaining(["게임 개발/퍼블리싱", "라이브 서비스 운영"]),
    );
    expect(keywords.customers).toEqual(
      expect.arrayContaining(["게이머/플레이어", "크리에이터/스트리머"]),
    );
    expect(keywords.sensitiveIssues).toContain("확률형 아이템/게임 규제");
    expect(keywords.businessRisks).toContain("라이브 서비스 장애 리스크");
    expect(keywords.opportunities).toEqual(
      expect.arrayContaining(["신작 출시", "라이브 서비스 성장"]),
    );
  });

  it("detects whether extracted context has any keyword", () => {
    expect(
      hasCompanyKeywords({
        industries: [],
        businessModel: [],
        customers: [],
        sensitiveIssues: [],
        businessRisks: [],
        opportunities: [],
      }),
    ).toBe(false);

    expect(
      hasCompanyKeywords({
        industries: ["IT/소프트웨어"],
        businessModel: [],
        customers: [],
        sensitiveIssues: [],
        businessRisks: [],
        opportunities: [],
      }),
    ).toBe(true);
  });

  it("normalizes keyword codes to Korean labels", () => {
    const normalized = normalizeCompanyExtractedContext({
      industries: ["IT_SOFTWARE", "AI_DATA"],
      businessModel: ["SOFTWARE_DEVELOPMENT"],
      customers: ["DEVELOPER_IT_WORKER", "GAMER_PLAYER"],
      sensitiveIssues: ["PRIVACY", "PROBABILITY_ITEM_REGULATION"],
      businessRisks: ["TECH_CHANGE", "LIVE_SERVICE_INCIDENT"],
      opportunities: ["DATA_DRIVEN_GROWTH", "NEW_GAME_RELEASE"],
    });

    expect(normalized.industries).toEqual(["IT/소프트웨어", "AI/데이터"]);
    expect(normalized.businessModel).toEqual(["소프트웨어 개발"]);
    expect(normalized.customers).toEqual(["개발자/IT 인력", "게이머/플레이어"]);
    expect(normalized.sensitiveIssues).toEqual([
      "개인정보 보호",
      "확률형 아이템/게임 규제",
    ]);
    expect(normalized.businessRisks).toEqual([
      "기술 변화 리스크",
      "라이브 서비스 장애 리스크",
    ]);
    expect(normalized.opportunities).toEqual(["데이터 기반 성장", "신작 출시"]);

    expect(toCompanyKeywordSelections(normalized).industries).toEqual([
      { code: "IT_SOFTWARE", label: "IT/소프트웨어" },
      { code: "AI_DATA", label: "AI/데이터" },
    ]);
  });
});
