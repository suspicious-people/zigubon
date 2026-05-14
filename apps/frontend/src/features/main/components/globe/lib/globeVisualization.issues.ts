import type {
  CountryIssueData,
  IssueData,
  SubIssueData,
} from "@/features/main/components/globe/lib/globe.types";
import type {
  CountryIssueFeed,
  IssueFeedItem,
  IssueSummaryStatus,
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
const SUMMARY_TITLE_FRAGMENT_MAX_LENGTH = 80;
const HANGUL_PATTERN = /[가-힣]/;
const ARTICLE_TITLE_TRANSLATION_PENDING = "제목 번역 준비 중입니다.";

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

function normalizeDisplayText(value: string | null | undefined) {
  const normalized = value?.replace(/\s+/g, " ").trim() ?? "";
  if (!normalized) return "현재 이슈";
  if (normalized.length <= SUMMARY_TITLE_FRAGMENT_MAX_LENGTH) return normalized;
  return `${normalized.slice(0, SUMMARY_TITLE_FRAGMENT_MAX_LENGTH).trim()}...`;
}

function buildArticleTitleSummary(
  issueTitle: string,
  summaryArticles: IssueFeedItem["summaryArticles"],
) {
  const title = normalizeDisplayText(issueTitle);
  const articleTitles = summaryArticles
    .filter((article) => {
      const status = article.titleStatus?.status;
      return status !== "PENDING" && status !== "PROCESSING";
    })
    .map((article) => normalizeDisplayText(article.title))
    .filter((articleTitle) => {
      return (
        articleTitle !== "현재 이슈" &&
        articleTitle !== ARTICLE_TITLE_TRANSLATION_PENDING &&
        HANGUL_PATTERN.test(articleTitle)
      );
    });

  if (articleTitles.length >= 2) {
    return `"${title}" 이슈는 "${articleTitles[0]}" 흐름을 중심으로 다뤄지고 있어요. 함께 살펴볼 부분은 "${articleTitles[1]}" 쟁점이며, 현재 상황을 이해하려면 두 흐름을 같이 보는 것이 좋아요.`;
  }

  if (articleTitles.length === 1) {
    return `"${title}" 이슈는 "${articleTitles[0]}" 흐름을 중심으로 다뤄지고 있어요. 현재는 이 사안의 구체적인 전개와 영향을 차분히 살펴볼 필요가 있어요.`;
  }

  return `"${title}" 이슈는 현재 주요하게 다뤄지는 사안이에요. 현재는 이 사안의 구체적인 전개와 영향을 차분히 살펴볼 필요가 있어요.`;
}

function normalizeSummary(
  value: string | null | undefined,
  issueTitle: string,
  summaryArticles: IssueFeedItem["summaryArticles"],
  summaryStatus: IssueSummaryStatus | null | undefined,
) {
  if (
    summaryStatus?.status === "PENDING" ||
    summaryStatus?.status === "PROCESSING"
  ) {
    return summaryStatus.displayMessage?.trim() || "요약 준비 중";
  }

  const normalized = value?.trim() ?? "";
  return normalized || buildArticleTitleSummary(issueTitle, summaryArticles);
}

function mapSubIssueFeedItem(subIssue: SubIssueFeedItem): SubIssueData {
  const summary = normalizeSummary(
    subIssue.summary,
    subIssue.title,
    subIssue.summaryArticles,
    subIssue.summaryStatus,
  );

  return {
    id: subIssue.id,
    title: subIssue.title,
    detail: summary,
    summary,
    summaryStatus: subIssue.summaryStatus ?? null,
    hotScore: subIssue.hotScore,
    summaryArticles: subIssue.summaryArticles,
  };
}

function mapIssueFeedItem(issue: IssueFeedItem): IssueData {
  return {
    id: issue.id,
    title: issue.title,
    summary: normalizeSummary(
      issue.summary,
      issue.title,
      issue.summaryArticles,
      issue.summaryStatus,
    ),
    background: issue.background?.trim() || undefined,
    summaryStatus: issue.summaryStatus ?? null,
    hotScore: issue.hotScore,
    summaryArticles: issue.summaryArticles,
    subIssues: issue.subIssues.map(mapSubIssueFeedItem),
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
    },
    feed.countryCode,
    { padSubIssues: false },
  );
}
