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
    issues: [],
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
