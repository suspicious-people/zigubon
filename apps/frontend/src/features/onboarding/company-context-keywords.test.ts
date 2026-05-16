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
      customers: ["DEVELOPER_IT_WORKER"],
      sensitiveIssues: ["PRIVACY"],
      businessRisks: ["TECH_CHANGE"],
      opportunities: ["DATA_DRIVEN_GROWTH"],
    });

    expect(normalized.industries).toEqual(["IT/소프트웨어", "AI/데이터"]);
    expect(normalized.businessModel).toEqual(["소프트웨어 개발"]);
    expect(normalized.customers).toEqual(["개발자/IT 인력"]);
    expect(normalized.sensitiveIssues).toEqual(["개인정보 보호"]);
    expect(normalized.businessRisks).toEqual(["기술 변화 리스크"]);
    expect(normalized.opportunities).toEqual(["데이터 기반 성장"]);

    expect(toCompanyKeywordSelections(normalized).industries).toEqual([
      { code: "IT_SOFTWARE", label: "IT/소프트웨어" },
      { code: "AI_DATA", label: "AI/데이터" },
    ]);
  });
});
