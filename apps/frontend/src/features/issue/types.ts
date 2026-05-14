import type { AiContentStatus, ArticleItem } from "@/features/article/types";
import type { ApiResponse } from "@/types/api";

export type IssueDetail = {
  id: string;
  title: string;
  summary: string;
  impactScore: number;
};

export type CountryIssueFeedQuery = {
  pipelineRunId?: string | number | null;
  asOf?: string | null;
};

export type PipelineRun = {
  id: string;
  runAt: string;
};

export type IssueSummaryFallbackType =
  | "NORMAL"
  | "EXTRACTIVE_FALLBACK"
  | "EMPTY_FALLBACK"
  | string;

export type IssueSummaryStatus = {
  status:
    | "READY"
    | "PENDING"
    | "PROCESSING"
    | "FAILED"
    | "SKIPPED"
    | "UNSUPPORTED"
    | string;
  displayMessage?: string | null;
  fallbackType?: IssueSummaryFallbackType | null;
  failureReason?: string | null;
  failureMessage?: string | null;
  sourceArticleCount: number;
  usedArticleCount: number;
};

export type { AiContentStatus };

export type SubIssueFeedItem = {
  id: string;
  title: string;
  summary: string | null;
  background: string | null;
  summaryStatus?: IssueSummaryStatus | null;
  hotScore: number;
  summaryArticles: ArticleItem[];
};

export type IssueFeedItem = {
  id: string;
  title: string;
  summary: string | null;
  background: string | null;
  summaryStatus?: IssueSummaryStatus | null;
  hotScore: number;
  summaryArticles: ArticleItem[];
  subIssues: SubIssueFeedItem[];
};

export type CountryIssueFeed = {
  countryCode: string;
  pipelineRun: PipelineRun | null;
  issues: IssueFeedItem[];
};

export type PersonalizedIssueSummary = {
  issueId: string;
  content: string;
  promptVersion: string;
  cached: boolean;
};

export type IssueSummaryGeneration = {
  issueId: string;
  issueType: string;
  summary: string;
  background: string;
  status: string;
  promptVersion: string;
  model: string;
  fallbackType?: IssueSummaryFallbackType | null;
  sourceArticleCount: number;
  usedArticleCount: number;
  warnings: string[];
};

export type CountryIssueFeedApiResponse = ApiResponse<CountryIssueFeed>;
export type PipelineRunTimeline = {
  runs: PipelineRun[];
};

export type PipelineRunTimelineQuery = {
  from?: string | null;
  to?: string | null;
};

export type PipelineRunTimelineApiResponse =
  ApiResponse<PipelineRunTimeline>;

export type IssueSummaryGenerationApiResponse =
  ApiResponse<IssueSummaryGeneration>;
export type PersonalizedIssueSummaryApiResponse =
  ApiResponse<PersonalizedIssueSummary>;
