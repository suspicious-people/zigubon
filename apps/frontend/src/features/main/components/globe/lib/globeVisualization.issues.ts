import type {
  CountryIssueData,
  IssueData,
  SubIssueData,
} from "@/features/main/components/globe/lib/globe.types";
import type {
  CountryIssueFeed,
  IssueFeedItem,
  SubIssueFeedItem,
} from "@/features/issue/types";

const DEFAULT_SUB_ISSUE_TEMPLATES: Array<{
  title: string;
  detail: (issueTitle: string, iso: string) => string;
}> = Array.from({ length: 10 }, (_, index) => ({
  title: `서브이슈 ${index + 1}`,
  detail: (issueTitle, iso) =>
    `${iso}의 "${issueTitle}" 이슈에서 서브이슈 ${index + 1}의 흐름을 점검합니다.`,
}));

type NormalizeCountryIssueOptions = {
  padSubIssues?: boolean;
};

function normalizeSubIssue(
  issue: IssueData,
  iso: string,
  subIssue: SubIssueData | undefined,
  index: number,
): SubIssueData {
  const template = DEFAULT_SUB_ISSUE_TEMPLATES[index];
  return {
    ...subIssue,
    id: subIssue?.id ?? `${issue.id}-sub-${index + 1}`,
    title: subIssue?.title ?? template?.title ?? `서브이슈 ${index + 1}`,
    detail:
      subIssue?.detail ??
      subIssue?.summary ??
      subIssue?.background ??
      template?.detail(issue.title, iso) ??
      `${iso}의 "${issue.title}" 세부 흐름을 점검합니다.`,
  };
}

function expandSubIssues(
  issue: IssueData,
  iso: string,
  padSubIssues: boolean,
): SubIssueData[] {
  if (!padSubIssues) {
    return issue.subIssues.map((subIssue, index) =>
      normalizeSubIssue(issue, iso, subIssue, index),
    );
  }

  return DEFAULT_SUB_ISSUE_TEMPLATES.map((_, index) =>
    normalizeSubIssue(issue, iso, issue.subIssues[index], index),
  );
}

export function normalizeCountryIssueData(
  countryIssueData: CountryIssueData,
  iso: string,
  options: NormalizeCountryIssueOptions = {},
): CountryIssueData {
  const padSubIssues = options.padSubIssues ?? true;

  return {
    ...countryIssueData,
    issues: countryIssueData.issues.map((issue) => ({
      ...issue,
      subIssues: expandSubIssues(issue, iso, padSubIssues),
    })),
  };
}

function normalizeSummary(value: string | null | undefined) {
  const normalized = value?.trim() ?? "";
  return normalized || "요약 정보가 아직 준비되지 않았습니다.";
}

function mapSubIssueFeedItem(subIssue: SubIssueFeedItem): SubIssueData {
  const summary = normalizeSummary(subIssue.summary);
  const background = subIssue.background?.trim() || undefined;

  return {
    id: subIssue.id,
    title: subIssue.title,
    detail: summary,
    summary,
    background,
    hotScore: subIssue.hotScore,
    summaryArticles: subIssue.summaryArticles,
  };
}

function mapIssueFeedItem(issue: IssueFeedItem): IssueData {
  return {
    id: issue.id,
    title: issue.title,
    summary: normalizeSummary(issue.summary),
    background: issue.background?.trim() || undefined,
    hotScore: issue.hotScore,
    summaryArticles: issue.summaryArticles,
    subIssues: issue.subIssues.map(mapSubIssueFeedItem),
  };
}

export function mapCountryIssueFeedToCountryIssueData(
  feed: CountryIssueFeed,
): CountryIssueData {
  return normalizeCountryIssueData(
    {
      countryOverview: `${feed.countryCode} 기준 최신 이슈 ${feed.issues.length}건을 불러왔습니다.`,
      issues: feed.issues.map(mapIssueFeedItem),
      pipelineRun: feed.pipelineRun,
    },
    feed.countryCode,
    { padSubIssues: false },
  );
}
