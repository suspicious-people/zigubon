import { describe, expect, it } from "vitest";
import type { SignupProfile } from "@/store/auth-store";
import { buildSignupOnboardingPayload } from "@/features/onboarding/onboarding-options";

const baseProfile: SignupProfile = {
  aiAnswer: "",
  explanationLevel: "GENERAL",
  job: "",
  interests: [],
  careerStatus: "EMPLOYED",
  roleCategoryCodes: ["ROLE_TECH_ENGINEERING"],
  industryCategoryCodes: [],
  interestTopicCodes: ["INTEREST_TECH_AI"],
  assetTopicCodes: [],
  perspectiveType: "PERSON",
  personaName: "김싸피",
  companyName: "",
  companyContext: "",
  companyKeywords: {
    industries: [],
    businessModel: [],
    customers: [],
    sensitiveIssues: [],
    businessRisks: [],
    opportunities: [],
  },
};

describe("buildSignupOnboardingPayload", () => {
  it("builds PERSON signup payload with persona name and existing selections", () => {
    const payload = buildSignupOnboardingPayload(baseProfile);

    expect(payload).toMatchObject({
      perspectiveType: "PERSON",
      personaName: "김싸피",
      userProfile: {
        careerStatus: "EMPLOYED",
        explanationLevel: "GENERAL",
      },
      companyProfile: null,
    });
    expect(payload.jobCategories?.roles).toEqual([
      {
        code: "ROLE_TECH_ENGINEERING",
        label: "기술 / 개발 / 엔지니어링",
      },
    ]);
    expect(payload.interestTopics).toEqual([
      {
        code: "INTEREST_TECH_AI",
        label: "기술/AI",
      },
    ]);
  });

  it("builds COMPANY signup payload with company profile and no personal selections", () => {
    const payload = buildSignupOnboardingPayload({
      ...baseProfile,
      perspectiveType: "COMPANY",
      personaName: "HL만도",
      companyName: "HL만도",
      companyContext: "HL만도는 모빌리티 부품과 자율주행 기술을 다룹니다.",
      companyKeywords: {
        industries: ["모빌리티"],
        businessModel: ["제조/공급"],
        customers: ["기업 고객"],
        sensitiveIssues: [],
        businessRisks: ["기술 변화 리스크"],
        opportunities: ["AI/자동화 활용"],
      },
    });

    expect(payload).toEqual({
      perspectiveType: "COMPANY",
      personaName: "HL만도",
      companyProfile: {
        companyName: "HL만도",
        companyContext: "HL만도는 모빌리티 부품과 자율주행 기술을 다룹니다.",
        keywords: {
          industries: [{ code: "MOBILITY", label: "모빌리티" }],
          businessModels: [{ code: "MANUFACTURING_SUPPLY", label: "제조/공급" }],
          customers: [{ code: "ENTERPRISE_CUSTOMER", label: "기업 고객" }],
          sensitiveIssues: [],
          risks: [{ code: "TECH_CHANGE", label: "기술 변화 리스크" }],
          opportunities: [{ code: "AI_AUTOMATION", label: "AI/자동화 활용" }],
        },
      },
      userProfile: {
        explanationLevel: "GENERAL",
      },
      jobCategories: null,
      interestTopics: [],
      assetTopics: [],
    });
  });
});
