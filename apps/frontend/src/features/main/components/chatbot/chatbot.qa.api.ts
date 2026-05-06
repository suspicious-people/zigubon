import { requestBackend } from "@/lib/api-client";
import type { WeatherToday } from "@/features/weather/types";

type ArticleSource = {
  id: string;
  title: string;
  url: string | null;
  sourceName: string | null;
  publishedAt: string | null;
};

export type ChatbotIssueQaRequest = {
  countryCode: string;
  issueId?: string | null;
  issueTitle?: string | null;
  subIssueId?: string | null;
  subIssueTitle?: string | null;
  question: string;
  pipelineRunId?: number | null;
  asOf?: string | null;
};

export type ChatbotIssueQaResponse = {
  countryCode: string;
  issueId: string;
  issueTitle: string;
  subIssueId: string | null;
  subIssueTitle: string | null;
  answer: string;
  sources: ArticleSource[];
  source: string;
};

type ChatbotIssueQaApiResponse = {
  success: boolean;
  data: ChatbotIssueQaResponse | null;
  error?: {
    code: string;
    message: string;
  } | null;
};

export function answerIssueQuestion(payload: ChatbotIssueQaRequest) {
  return requestBackend<ChatbotIssueQaApiResponse>("/api/chatbot/issues/qa", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export type ChatbotWeatherQaRequest = {
  question: string;
  weather?: WeatherToday | null;
  comparisonWeather?: WeatherToday | null;
};

export type ChatbotWeatherQaResponse = {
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

export type ChatbotGeneralQaRequest = {
  question: string;
};

export type ChatbotGeneralQaResponse = {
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
