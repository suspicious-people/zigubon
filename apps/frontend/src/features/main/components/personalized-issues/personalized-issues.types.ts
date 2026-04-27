export type PersonalizedIssueScore = number;

export type PersonalizedIssueApiItem = {
  issueId: string;
  issueTitle: string;
  issueSummary: string;
  countryCode: string;
  countryName: string;
  category: string;
  relevanceScore: PersonalizedIssueScore;
  importanceScore: PersonalizedIssueScore;
};

export type PersonalizedIssuesApiResponse = {
  generatedAt: string;
  issues: PersonalizedIssueApiItem[];
};

export type PersonalizedIssue = {
  id: string;
  title: string;
  summary: string;
  country: {
    code: string;
    name: string;
  };
  category: string;
  relevanceScore: PersonalizedIssueScore;
  importanceScore: PersonalizedIssueScore;
};

export type PersonalizedIssuesStatus =
  | "loading"
  | "success"
  | "empty"
  | "error";

export type PersonalizedIssuesMockScenario =
  | "success"
  | "loading"
  | "empty"
  | "error";

export const normalizeIssueScore = (value: number) =>
  Math.min(100, Math.max(0, Math.round(value)));

export const mapPersonalizedIssueFromApi = (
  item: PersonalizedIssueApiItem,
): PersonalizedIssue => ({
  id: item.issueId,
  title: item.issueTitle,
  summary: item.issueSummary,
  country: {
    code: item.countryCode,
    name: item.countryName,
  },
  category: item.category,
  relevanceScore: normalizeIssueScore(item.relevanceScore),
  importanceScore: normalizeIssueScore(item.importanceScore),
});

export const mapPersonalizedIssuesFromApi = (
  response: PersonalizedIssuesApiResponse,
): PersonalizedIssue[] =>
  response.issues.map((issue) => mapPersonalizedIssueFromApi(issue));
