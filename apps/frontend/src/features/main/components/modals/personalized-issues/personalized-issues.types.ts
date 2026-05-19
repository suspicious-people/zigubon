import type { ApiResponse } from "@/types/api";

export type PersonalizedIssueScore = number;

export type PersonalizedIssueApiItem = {
  issueId: string;
  pipelineRunId: string;
  issueTitle: string;
  issueSummary: string | null;
  countryCode: string;
  countryName: string | null;
  category: string | null;
  isCurrent: boolean;
  observedAt: string | null;
  recommendationReason: string | null;
  relevanceScore: PersonalizedIssueScore;
  importanceScore: PersonalizedIssueScore;
};

export type PersonalizedIssuesApiResponse = {
  generatedAt: string;
  persona: PersonalizedIssuePersona | null;
  issues: PersonalizedIssueApiItem[];
};

export type PersonalizedIssuesBackendResponse =
  ApiResponse<PersonalizedIssuesApiResponse>;

export type PersonalizedIssue = {
  id: string;
  pipelineRunId: string;
  title: string;
  summary: string;
  country: {
    code: string;
    name: string;
  };
  category: string | null;
  observation: {
    isCurrent: boolean;
    observedAt: string | null;
  };
  recommendationReason: string;
  relevanceScore: PersonalizedIssueScore;
  importanceScore: PersonalizedIssueScore;
};

export type PersonalizedIssuePersona = {
  id: string;
  name: string;
  perspectiveType: "PERSON" | "COMPANY" | string;
  isDefault: boolean;
};

export type PersonalizedIssuesStatus =
  | "loading"
  | "success"
  | "empty"
  | "error";

export const normalizeIssueScore = (value: number) =>
  Math.min(100, Math.max(0, Math.round(value)));

export const mapPersonalizedIssueFromApi = (
  issue: PersonalizedIssueApiItem,
): PersonalizedIssue => ({
  id: issue.issueId,
  pipelineRunId: issue.pipelineRunId,
  title: issue.issueTitle,
  summary: issue.issueSummary ?? "",
  country: {
    code: issue.countryCode,
    name: issue.countryName ?? issue.countryCode,
  },
  category: issue.category,
  observation: {
    isCurrent: issue.isCurrent,
    observedAt: issue.observedAt,
  },
  recommendationReason: issue.recommendationReason ?? "",
  relevanceScore: normalizeIssueScore(issue.relevanceScore),
  importanceScore: normalizeIssueScore(issue.importanceScore),
});

export const mapPersonalizedIssuesFromApi = (
  response: PersonalizedIssuesApiResponse,
): PersonalizedIssue[] =>
  response.issues.map((issue) => mapPersonalizedIssueFromApi(issue));
