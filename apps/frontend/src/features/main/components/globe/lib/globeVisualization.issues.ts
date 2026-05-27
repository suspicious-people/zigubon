import type {
  CountryIssueData,
  IssueData,
  RelatedCountryData,
  SubIssueData,
} from "@/features/main/components/globe/lib/globe.types";
import type {
  CountryIssueFeed,
  CountryIssueOverview,
  IssueOverviewItem,
  IssueFeedItem,
  IssueSummaryStatus,
  SubIssueFeedItem,
  RelatedCountryItem,
} from "@/features/issue/types";
import { isDisplayableSummaryStatus } from "@/features/main/components/globe/lib/summaryPresentation";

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

function normalizeSummary(
  value: string | null | undefined,
  summaryStatus: IssueSummaryStatus | null | undefined,
) {
  if (!isDisplayableSummaryStatus(summaryStatus)) {
    return "";
  }

  return value?.trim() ?? "";
}

function mapRelatedCountryItem(
  relatedCountry: RelatedCountryItem,
): RelatedCountryData {
  return {
    countryCode: relatedCountry.countryCode,
    countryName: relatedCountry.countryName,
    role: relatedCountry.role,
    score: relatedCountry.score,
    evidenceArticleCount: relatedCountry.evidenceArticleCount,
    sourceCount: relatedCountry.sourceCount,
    evidenceType: relatedCountry.evidenceType,
    description: relatedCountry.description,
    articles: relatedCountry.articles ?? [],
  };
}

function mapSubIssueFeedItem(subIssue: SubIssueFeedItem): SubIssueData {
  const summary = normalizeSummary(subIssue.summary, subIssue.summaryStatus);

  return {
    id: subIssue.id,
    title: subIssue.title,
    detail: summary,
    summary,
    keywords: subIssue.keywords ?? [],
    firstDetectedAt: subIssue.firstDetectedAt ?? null,
    lastDetectedAt: subIssue.lastDetectedAt ?? null,
    summaryStatus: subIssue.summaryStatus ?? null,
    hotScore: subIssue.hotScore,
    relatedCountries: (subIssue.relatedCountries ?? []).map(
      mapRelatedCountryItem,
    ),
    summaryArticles: subIssue.summaryArticles,
  };
}

function mapIssueFeedItem(issue: IssueFeedItem): IssueData {
  return {
    id: issue.id,
    title: issue.title,
    summary: normalizeSummary(issue.summary, issue.summaryStatus),
    background: isDisplayableSummaryStatus(issue.summaryStatus)
      ? issue.background?.trim() || undefined
      : undefined,
    keywords: issue.keywords ?? [],
    firstDetectedAt: issue.firstDetectedAt ?? null,
    lastDetectedAt: issue.lastDetectedAt ?? null,
    summaryStatus: issue.summaryStatus ?? null,
    hotScore: issue.hotScore,
    relatedCountries: (issue.relatedCountries ?? []).map(mapRelatedCountryItem),
    summaryArticles: issue.summaryArticles,
    subIssues: issue.subIssues.map(mapSubIssueFeedItem),
  };
}

function mapIssueOverviewItem(issue: IssueOverviewItem): IssueData {
  return {
    id: issue.id,
    title: issue.title,
    summary: "",
    firstDetectedAt: issue.firstDetectedAt ?? null,
    lastDetectedAt: issue.lastDetectedAt ?? null,
    summaryStatus: issue.summaryStatus ?? null,
    hotScore: issue.hotScore,
    relatedCountries: [],
    summaryArticles: [],
    subIssues: [],
  };
}

export function mapCountryIssueOverviewToCountryIssueData(
  overview: CountryIssueOverview,
): CountryIssueData {
  const hasIssues = overview.issues.length > 0;

  return {
    countryOverview: `${overview.countryCode} 기준 이슈 ${overview.issues.length}건을 불러왔습니다.`,
    issues: overview.issues.map(mapIssueOverviewItem),
    pipelineRun: overview.pipelineRun,
    issueFeedStatus: hasIssues
      ? {
          kind: "ready",
          message: "이슈 목록을 불러왔습니다.",
        }
      : {
          kind: "empty",
          message:
            "지금은 이 국가에 대해 보여드릴 이슈가 없습니다. 잠시 후 다시 확인해 주세요.",
        },
    feedScope: "overview",
  };
}

export function mapCountryIssueFeedToCountryIssueData(
  feed: CountryIssueFeed,
): CountryIssueData {
  const hasIssues = feed.issues.length > 0;

  return normalizeCountryIssueData(
    {
      countryOverview: `${feed.countryCode} 기준 최신 이슈 ${feed.issues.length}건을 불러왔습니다.`,
      issues: feed.issues.map(mapIssueFeedItem),
      pipelineRun: feed.pipelineRun,
      issueFeedStatus: hasIssues
        ? {
            kind: "ready",
            message: "최신 이슈 데이터를 불러왔습니다.",
          }
        : {
            kind: "empty",
            message:
              "지금은 이 국가에 대해 보여드릴 이슈가 없습니다. 잠시 후 다시 확인해 주세요.",
          },
      feedScope: "detail",
    },
    feed.countryCode,
    { padSubIssues: false },
  );
}
