import { requestBackend } from "@/lib/api-client";
import type { WeatherToday } from "@/features/weather/types";

type ArticleSource = {
  id: string;
  title: string;
  url: string | null;
  sourceName: string | null;
  publishedAt: string | null;
};

type ChatbotIssueQaRequest = {
  countryCode: string;
  issueId?: string | null;
  issueTitle?: string | null;
  subIssueId?: string | null;
  subIssueTitle?: string | null;
  targetCountryCode?: string | null;
  targetCountryName?: string | null;
  question: string;
  pipelineRunId?: number | null;
  asOf?: string | null;
};

type ChatbotIssueQaResponse = {
  countryCode: string;
  issueId: string;
  issueTitle: string;
  subIssueId: string | null;
  subIssueTitle: string | null;
  answer: string;
  answerSections?: Array<{
    kind: string;
    label: string;
    content: string;
  }>;
  sources: ArticleSource[];
  relatedVideos: Array<{
    videoId: string;
    title: string;
    channelTitle: string;
    description: string | null;
    publishedAt: string | null;
    thumbnailUrl: string | null;
    url: string;
    embedUrl: string;
    relevanceScore: number;
    reason: string;
  }>;
  source: string;
};

type ChatbotIssueRelatedVideosResponse = Omit<
  ChatbotIssueQaResponse,
  "answer" | "sources"
>;

type ChatbotIssueQaApiResponse = {
  success: boolean;
  data: ChatbotIssueQaResponse | null;
  error?: {
    code: string;
    message: string;
  } | null;
};

type ChatbotIssueRelatedVideosApiResponse = {
  success: boolean;
  data: ChatbotIssueRelatedVideosResponse | null;
  error?: {
    code: string;
    message: string;
  } | null;
};

export function answerIssueQuestion(
  payload: ChatbotIssueQaRequest,
  traceId?: string,
) {
  return requestBackend<ChatbotIssueQaApiResponse>("/api/chatbot/issues/qa", {
    method: "POST",
    headers: traceId
      ? {
          "x-chatbot-trace-id": traceId,
        }
      : undefined,
    body: JSON.stringify(payload),
  });
}

export function fetchIssueRelatedVideos(
  payload: ChatbotIssueQaRequest,
  traceId?: string,
) {
  return requestBackend<ChatbotIssueRelatedVideosApiResponse>(
    "/api/chatbot/issues/related-videos",
    {
      method: "POST",
      headers: traceId
        ? {
            "x-chatbot-trace-id": traceId,
          }
        : undefined,
      body: JSON.stringify(payload),
    },
  );
}

type ChatbotWeatherQaRequest = {
  question: string;
  weather?: WeatherToday | null;
  comparisonWeather?: WeatherToday | null;
};

type ChatbotWeatherQaResponse = {
  answerText: string;
  speechText: string;
  source: string;
};

type ChatbotWeatherQaApiResponse = {
  success: boolean;
  data: ChatbotWeatherQaResponse | null;
  error?: {
    code: string;
    message: string;
  } | null;
};

export function answerWeatherQuestion(
  payload: ChatbotWeatherQaRequest,
  traceId?: string,
) {
  return requestBackend<ChatbotWeatherQaApiResponse>(
    "/api/ai/chat/weather-qa",
    {
      method: "POST",
      headers: traceId
        ? {
            "x-chatbot-trace-id": traceId,
          }
        : undefined,
      body: JSON.stringify(payload),
    },
  );
}

type ChatbotGeneralQaRequest = {
  question: string;
};

type ChatbotGeneralQaResponse = {
  answerText: string;
  speechText: string;
  source: string;
};

type ChatbotGeneralQaApiResponse = {
  success: boolean;
  data: ChatbotGeneralQaResponse | null;
  error?: {
    code: string;
    message: string;
  } | null;
};

export function answerGeneralQuestion(
  payload: ChatbotGeneralQaRequest,
  traceId?: string,
) {
  return requestBackend<ChatbotGeneralQaApiResponse>(
    "/api/ai/chat/general-qa",
    {
      method: "POST",
      headers: traceId
        ? {
            "x-chatbot-trace-id": traceId,
          }
        : undefined,
      body: JSON.stringify(payload),
    },
  );
}
