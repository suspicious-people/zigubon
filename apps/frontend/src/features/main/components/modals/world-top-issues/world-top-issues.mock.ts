import {
  mapWorldTopIssuesFromApi,
  type WorldTopIssue,
  type WorldTopIssuesApiResponse,
  type WorldTopIssuesMockScenario,
  type WorldTopIssuesStatus,
} from "@/features/main/components/modals/world-top-issues/world-top-issues.types";

export const WORLD_TOP_ISSUES_MOCK_RESPONSE: WorldTopIssuesApiResponse = {
  generatedAt: "2026-04-27T09:00:00.000Z",
  issues: [
    {
      issueId: "USA-issue-4",
      issueTitle: "빅테크 AI 투자",
      issueSummary:
        "대규모 인프라 투자 경쟁이 확산되며 반도체, 전력, 데이터센터 공급망 변동성이 동시에 확대되고 있습니다.",
      category: "기술",
      primaryCountryCode: "USA",
      primaryCountryName: "미국",
      majorCountries: [
        { countryCode: "USA", countryName: "미국" },
        { countryCode: "KOR", countryName: "대한민국" },
        { countryCode: "JPN", countryName: "일본" },
        { countryCode: "ARE", countryName: "아랍에미리트" },
      ],
      importanceScore: 94,
      impactScore: 91,
    },
    {
      issueId: "KOR-issue-2",
      issueTitle: "반도체 수요 회복",
      issueSummary:
        "첨단 공정 수요 회복 기대와 재고 조정 신호가 교차하면서 관련 기업 투자 및 생산 전략이 빠르게 재편되고 있습니다.",
      category: "반도체",
      primaryCountryCode: "KOR",
      primaryCountryName: "대한민국",
      majorCountries: [
        { countryCode: "KOR", countryName: "대한민국" },
        { countryCode: "USA", countryName: "미국" },
        { countryCode: "JPN", countryName: "일본" },
        { countryCode: "ARE", countryName: "아랍에미리트" },
      ],
      importanceScore: 90,
      impactScore: 88,
    },
    {
      issueId: "JPN-issue-6",
      issueTitle: "통화정책 정상화",
      issueSummary:
        "정책 전환 속도에 대한 시장 민감도가 높아지며 금리와 환율 변동이 무역 및 금융시장 전반에 파급되고 있습니다.",
      category: "금융",
      primaryCountryCode: "JPN",
      primaryCountryName: "일본",
      majorCountries: [
        { countryCode: "JPN", countryName: "일본" },
        { countryCode: "USA", countryName: "미국" },
        { countryCode: "KOR", countryName: "대한민국" },
        { countryCode: "ARE", countryName: "아랍에미리트" },
      ],
      importanceScore: 86,
      impactScore: 84,
    },
    {
      issueId: "ARE-issue-1",
      issueTitle: "에너지 전환 투자",
      issueSummary:
        "중동 에너지 허브의 재생에너지·수소 투자 흐름이 원유 수급, 물류, 금융시장 기대를 함께 흔들고 있습니다.",
      category: "에너지",
      primaryCountryCode: "ARE",
      primaryCountryName: "아랍에미리트",
      majorCountries: [
        { countryCode: "ARE", countryName: "아랍에미리트" },
        { countryCode: "USA", countryName: "미국" },
        { countryCode: "KOR", countryName: "대한민국" },
        { countryCode: "JPN", countryName: "일본" },
      ],
      importanceScore: 83,
      impactScore: 81,
    },
  ],
};

export const WORLD_TOP_ISSUES_EMPTY_RESPONSE: WorldTopIssuesApiResponse = {
  generatedAt: "2026-04-27T09:00:00.000Z",
  issues: [],
};

export const WORLD_TOP_ISSUES_MOCK_ERROR_MESSAGE =
  "세계 Top 이슈를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";

type WorldTopIssuesScenarioData = {
  status: WorldTopIssuesStatus;
  issues: WorldTopIssue[];
  errorMessage: string | null;
};

export const WORLD_TOP_ISSUES_SCENARIO_DATA: Record<
  WorldTopIssuesMockScenario,
  WorldTopIssuesScenarioData
> = {
  success: {
    status: "success",
    issues: mapWorldTopIssuesFromApi(WORLD_TOP_ISSUES_MOCK_RESPONSE),
    errorMessage: null,
  },
  loading: {
    status: "loading",
    issues: [],
    errorMessage: null,
  },
  empty: {
    status: "empty",
    issues: mapWorldTopIssuesFromApi(WORLD_TOP_ISSUES_EMPTY_RESPONSE),
    errorMessage: null,
  },
  error: {
    status: "error",
    issues: [],
    errorMessage: WORLD_TOP_ISSUES_MOCK_ERROR_MESSAGE,
  },
};
