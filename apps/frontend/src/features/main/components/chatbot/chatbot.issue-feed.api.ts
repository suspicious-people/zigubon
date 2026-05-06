import { requestBackend } from "@/lib/api-client";

type ArticleSummary = {
  id: string;
  title: string;
  url: string | null;
  sourceName: string | null;
  publishedAt: string | null;
};

export type ChatbotIssueFeedItem = {
  id: string;
  title: string;
  summary: string;
  hotScore: number | null;
  summaryArticles: ArticleSummary[];
  subIssues: Array<{
    id: string;
    title: string;
    summary: string;
    hotScore: number | null;
    summaryArticles: ArticleSummary[];
  }>;
};

export type ChatbotCountryIssueFeed = {
  countryCode: string;
  pipelineRun: {
    id: string;
    runAt: string;
  } | null;
  issues: ChatbotIssueFeedItem[];
};

type ChatbotCountryIssueFeedApiResponse = {
  success: boolean;
  data: ChatbotCountryIssueFeed | null;
  error?: {
    code: string;
    message: string;
  } | null;
};

export function getChatbotCountryIssueFeed(
  countryCode: string,
  options?: {
    asOf?: string | null;
    pipelineRunId?: string | number | null;
  },
) {
  return requestBackend<ChatbotCountryIssueFeedApiResponse>(
    `/api/countries/${countryCode}/issues`,
    {
      query: {
        asOf: options?.asOf,
        pipelineRunId: options?.pipelineRunId,
      },
    },
  );
}
