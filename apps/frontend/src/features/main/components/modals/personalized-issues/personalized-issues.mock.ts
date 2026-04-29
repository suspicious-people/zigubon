import {
  mapPersonalizedIssuesFromApi,
  type PersonalizedIssue,
  type PersonalizedIssuesApiResponse,
  type PersonalizedIssuesMockScenario,
  type PersonalizedIssuesStatus,
} from "@/features/main/components/modals/personalized-issues/personalized-issues.types";

export const PERSONALIZED_ISSUES_MOCK_RESPONSE: PersonalizedIssuesApiResponse =
  {
    generatedAt: "2026-04-27T09:00:00.000Z",
    issues: [
      {
        issueId: "KOR-issue-1",
        issueTitle: "친환경 에너지 보조금 개편안 발표",
        issueSummary:
          "산업 전환 지원 대상이 확대되며 관련 장비 수요와 정책 변동성 영향이 동시에 커지고 있습니다.",
        countryCode: "KOR",
        countryName: "대한민국",
        category: "에너지",
        relevanceScore: 91,
        importanceScore: 88,
      },
      {
        issueId: "USA-issue-4",
        issueTitle: "미국 반도체 공급망 재편 2단계 착수",
        issueSummary:
          "핵심 장비 및 소재 조달 경로가 조정되면서 글로벌 밸류체인 관련 기업 변동성 확대가 예상됩니다.",
        countryCode: "USA",
        countryName: "미국",
        category: "반도체",
        relevanceScore: 84,
        importanceScore: 79,
      },
      {
        issueId: "JPN-issue-6",
        issueTitle: "일본 통화정책 정상화 속도 점검",
        issueSummary:
          "장기 금리와 환율 전망이 조정되며 해외 자산 배분 전략에 영향을 줄 수 있는 신호가 확인됩니다.",
        countryCode: "JPN",
        countryName: "일본",
        category: "금융",
        relevanceScore: 72,
        importanceScore: 83,
      },
      {
        issueId: "ARE-issue-1",
        issueTitle: "아랍에미리트 에너지 전환 투자 확대",
        issueSummary:
          "재생에너지와 수소 인프라 투자가 확대되며 에너지 가격, 물류 허브 경쟁, 중동 금융시장 흐름에 영향을 줄 수 있습니다.",
        countryCode: "ARE",
        countryName: "아랍에미리트",
        category: "에너지",
        relevanceScore: 69,
        importanceScore: 80,
      },
    ],
  };

export const PERSONALIZED_ISSUES_EMPTY_RESPONSE: PersonalizedIssuesApiResponse =
  {
    generatedAt: "2026-04-27T09:00:00.000Z",
    issues: [],
  };

export const PERSONALIZED_ISSUES_MOCK_ERROR_MESSAGE =
  "맞춤 이슈를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";

type PersonalizedIssuesScenarioData = {
  status: PersonalizedIssuesStatus;
  issues: PersonalizedIssue[];
  errorMessage: string | null;
};

export const PERSONALIZED_ISSUES_SCENARIO_DATA: Record<
  PersonalizedIssuesMockScenario,
  PersonalizedIssuesScenarioData
> = {
  success: {
    status: "success",
    issues: mapPersonalizedIssuesFromApi(PERSONALIZED_ISSUES_MOCK_RESPONSE),
    errorMessage: null,
  },
  loading: {
    status: "loading",
    issues: [],
    errorMessage: null,
  },
  empty: {
    status: "empty",
    issues: mapPersonalizedIssuesFromApi(PERSONALIZED_ISSUES_EMPTY_RESPONSE),
    errorMessage: null,
  },
  error: {
    status: "error",
    issues: [],
    errorMessage: PERSONALIZED_ISSUES_MOCK_ERROR_MESSAGE,
  },
};
