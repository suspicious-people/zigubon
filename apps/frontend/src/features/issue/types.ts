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

export type IssueCountryEvidenceType =
  | "EXPLICIT"
  | "INFERRED"
  | "MIXED"
  | string;

export type RelatedCountryItem = {
  countryCode: string;
  countryName: string;
  role: "PRIMARY" | "AFFECTED" | "MENTIONED" | string;
  score: number;
  evidenceArticleCount: number;
  sourceCount: number;
  evidenceType: IssueCountryEvidenceType;
  description: string | null;
  articles?: ArticleItem[];
};

export type SubIssueFeedItem = {
  id: string;
  title: string;
  summary: string | null;
  background: string | null;
  keywords?: string[];
  firstDetectedAt?: string | null;
  lastDetectedAt?: string | null;
  summaryStatus?: IssueSummaryStatus | null;
  hotScore: number;
  relatedCountries?: RelatedCountryItem[];
  summaryArticles: ArticleItem[];
};

export type IssueFeedItem = {
  id: string;
  title: string;
  summary: string | null;
  background: string | null;
  keywords?: string[];
  firstDetectedAt?: string | null;
  lastDetectedAt?: string | null;
  summaryStatus?: IssueSummaryStatus | null;
  hotScore: number;
  relatedCountries?: RelatedCountryItem[];
  summaryArticles: ArticleItem[];
  subIssues: SubIssueFeedItem[];
};

export type CountryIssueFeed = {
  countryCode: string;
  pipelineRun: PipelineRun | null;
  issues: IssueFeedItem[];
};

export type IssueOverviewItem = {
  id: string;
  title: string;
  firstDetectedAt?: string | null;
  lastDetectedAt?: string | null;
  summaryStatus?: IssueSummaryStatus | null;
  hotScore: number;
};

export type CountryIssueOverview = {
  countryCode: string;
  pipelineRun: PipelineRun | null;
  issues: IssueOverviewItem[];
};

export type PersonalizedIssueSummary = {
  issueId: string;
  content: string;
  promptVersion: string;
  cached: boolean;
  highlightKeywords: string[];
};

export type IssueSummaryGeneration = {
  issueId: string;
  issueType: string;
  summary: string;
  background: string;
  keywords: string[];
  status: string;
  promptVersion: string;
  model: string;
  fallbackType?: IssueSummaryFallbackType | null;
  sourceArticleCount: number;
  usedArticleCount: number;
  warnings: string[];
};

export type IssueDetailSummary = {
  issueId: string;
  issueType: string;
  summary: string | null;
  background: string | null;
  keywords: string[];
  status: string;
  promptVersion: string | null;
  model: string | null;
  fallbackType?: IssueSummaryFallbackType | null;
  sourceArticleCount: number;
  usedArticleCount: number;
};

export type IssueDetailSection = {
  section: string;
  status: string;
  reason?: string | null;
};

export type IssueDetailEnsure = {
  issueId: string;
  summary: IssueDetailSummary | null;
  relatedCountries: RelatedCountryItem[];
  personalizedSummary: PersonalizedIssueSummary | null;
  sections: IssueDetailSection[];
};

export type IssueDetailEnsureRequest = {
  countryCode?: string | null;
  sections?: Array<
    "SUMMARY" | "BACKGROUND" | "RELATED_COUNTRIES" | "PERSONALIZED" | string
  >;
  force?: boolean;
  personaId?: string | null;
};

export type CountryIssueFeedApiResponse = ApiResponse<CountryIssueFeed>;
export type CountryIssueOverviewApiResponse = ApiResponse<
  CountryIssueOverview[]
>;
export type PipelineRunTimeline = {
  runs: PipelineRun[];
};

export type PipelineRunTimelineQuery = {
  from?: string | null;
  to?: string | null;
};

export type PipelineRunTimelineApiResponse = ApiResponse<PipelineRunTimeline>;

export type IssueSummaryGenerationApiResponse =
  ApiResponse<IssueSummaryGeneration>;
export type PersonalizedIssueSummaryApiResponse =
  ApiResponse<PersonalizedIssueSummary>;
export type IssueRelatedCountriesApiResponse = ApiResponse<
  RelatedCountryItem[]
>;
export type IssueDetailEnsureApiResponse = ApiResponse<IssueDetailEnsure>;
