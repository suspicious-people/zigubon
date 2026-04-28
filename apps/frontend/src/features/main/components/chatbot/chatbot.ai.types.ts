import type { IntentType } from "@/features/main/components/chatbot/chatbot.intent.types";

export type LlmIntentAction = {
  intent:
    | "GREETING"
    | "PERSONAL_ISSUE"
    | "WORLD_TOP_ISSUE"
    | "WEATHER"
    | "UNKNOWN";
  raw_segment: string;
  params: {
    location_name: string | null;
    date_text: string | null;
    relevance_scope: string | null;
    ranking_scope: string | null;
    ranking_period: string | null;
  };
};

export type LlmIntentParseRequest = {
  message: string;
  context?: {
    previous_intent?: IntentType | null;
    previous_weather_location_name?: string | null;
    active_country_id?: string | null;
  };
};

export type LlmIntentParseResponse = {
  actions: LlmIntentAction[];
  confidence: number;
  fallback_recommended: boolean;
  source: "llm";
};

export type LlmIntentParseApiResponse = {
  success: boolean;
  data: LlmIntentParseResponse | null;
  error?: {
    code: string;
    message: string;
  } | null;
};
