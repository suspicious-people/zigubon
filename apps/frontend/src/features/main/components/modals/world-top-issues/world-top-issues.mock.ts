import {
  mapWorldTopIssuesFromApi,
  type WorldTopIssue,
  type WorldTopIssuesApiResponse,
  type WorldTopIssuesMockScenario,
  type WorldTopIssuesStatus,
} from "@/features/main/components/modals/world-top-issues/world-top-issues.types";

export const WORLD_TOP_ISSUES_MOCK_RESPONSE: WorldTopIssuesApiResponse = {
  generatedAt: "2026-04-27T09:00:00.000Z",
  issues: [],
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
