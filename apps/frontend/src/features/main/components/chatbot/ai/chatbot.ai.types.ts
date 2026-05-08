import type { IntentType } from "@/features/main/components/chatbot/intent/chatbot.intent.types";

export type LlmIntentAction = {
  intent:
    | "GREETING"
    | "THANKS"
    | "CLOSE_CHATBOT_PANEL"
    | "MINIMIZE_CHATBOT_PANEL"
    | "ENABLE_VOICE_MODE"
    | "DISABLE_VOICE_MODE"
    | "ENABLE_SPEECH_ANSWER"
    | "DISABLE_SPEECH_ANSWER"
    | "REQUEST_MICROPHONE_PERMISSION"
    | "REQUEST_NOTIFICATION_PERMISSION"
    | "READ_TEXT_ALOUD"
    | "PERSONAL_ISSUE"
    | "WORLD_TOP_ISSUE"
    | "WEATHER"
    | "ISSUE_QA"
    | "WEATHER_QA"
    | "GENERAL_QA"
    | "COUNTRY_ISSUE_LIST"
    | "COUNTRY_ISSUE_DETAIL"
    | "SUB_ISSUE_LIST"
    | "SUB_ISSUE_DETAIL"
    | "RESET_GLOBE_VIEW"
    | "CURRENT_TIME_VIEW"
    | "UNKNOWN";
  raw_segment: string;
  params: {
    location_name: string | null;
    date_text: string | null;
    relevance_scope: string | null;
    ranking_scope: string | null;
    ranking_period: string | null;
    country_id: string | null;
    issue_id: string | null;
    issue_number: number | null;
    sub_issue_id: string | null;
    sub_issue_number: number | null;
    text_to_read?: string | null;
  };
};

export type LlmIntentParseRequest = {
  message: string;
  context?: {
    previous_intent?: IntentType | null;
    previous_weather_location_name?: string | null;
    active_country_id?: string | null;
    selected_country_id?: string | null;
    selected_issue_id?: string | null;
    selected_sub_issue_id?: string | null;
    current_date?: string | null;
    current_date_time?: string | null;
    active_modal_type?: string | null;
    active_panel_type?: string | null;
    visible_issue_list?: Array<{
      index: number;
      issue_id: string;
      title_ko: string;
      country_id: string;
    }>;
    visible_sub_issue_list?: Array<{
      index: number;
      sub_issue_id: string;
      title_ko: string;
      parent_issue_id: string;
    }>;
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
