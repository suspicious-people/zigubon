import type { ChatIntent } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import { splitChatInputIntoIntentTexts } from "@/features/main/components/chatbot/intent/chatbot.multi-intent";

export type DeterministicRouteConfidence = "high" | "medium" | "low";
export type DeterministicRouteStatus = "handled" | "candidate" | "unhandled";

type BaseDeterministicRoute = {
  confidence: DeterministicRouteConfidence;
  intents: ChatIntent[];
  reason: string;
  segments: string[];
  status: DeterministicRouteStatus;
};

export type DeterministicChatRoute =
  | (BaseDeterministicRoute & {
      confidence: "high";
      status: "handled";
    })
  | (BaseDeterministicRoute & {
      confidence: "medium";
      status: "candidate";
    })
  | (BaseDeterministicRoute & {
      confidence: "low";
      status: "unhandled";
    });

export function canHandleIntentDeterministically(intent: ChatIntent) {
  if (intent.type === "UNKNOWN") {
    return false;
  }

  if (
    intent.type === "GREETING" ||
    intent.type === "BOT_IDENTITY" ||
    intent.type === "CAPABILITY_HELP" ||
    intent.type === "THANKS" ||
    intent.type === "CLOSE_MODAL" ||
    intent.type === "CLOSE_CHATBOT_PANEL" ||
    intent.type === "MINIMIZE_CHATBOT_PANEL" ||
    intent.type === "LOGOUT" ||
    intent.type === "ENABLE_VOICE_MODE" ||
    intent.type === "DISABLE_VOICE_MODE" ||
    intent.type === "ENABLE_SPEECH_ANSWER" ||
    intent.type === "DISABLE_SPEECH_ANSWER" ||
    intent.type === "REQUEST_MICROPHONE_PERMISSION" ||
    intent.type === "REQUEST_NOTIFICATION_PERMISSION" ||
    intent.type === "READ_TEXT_ALOUD" ||
    intent.type === "CLEAR_CHAT_MESSAGES" ||
    intent.type === "PLAY_RELATED_VIDEO" ||
    intent.type === "SHOW_RELATED_VIDEO_LIST" ||
    intent.type === "MAP_VIEW" ||
    intent.type === "GLOBE_VIEW" ||
    intent.type === "RESET_GLOBE_VIEW" ||
    intent.type === "CURRENT_TIME_VIEW" ||
    intent.type === "SCREEN_CONTEXT"
  ) {
    return true;
  }

  if (intent.type === "PERSONAL_ISSUE" || intent.type === "WORLD_TOP_ISSUE") {
    return true;
  }

  if (intent.type === "WEATHER") {
    return true;
  }

  if (intent.type === "ISSUE_QA" || intent.type === "WEATHER_QA") {
    return true;
  }

  if (intent.type === "GENERAL_QA") {
    return true;
  }

  if (
    intent.type === "COUNTRY_ISSUE_LIST" ||
    intent.type === "COUNTRY_ISSUE_DETAIL"
  ) {
    return true;
  }

  if (
    intent.type === "SUB_ISSUE_LIST" ||
    intent.type === "SUB_ISSUE_DETAIL" ||
    intent.type === "SUB_ISSUE_BACK"
  ) {
    return true;
  }

  return false;
}

export function routeChatInputDeterministically(
  input: string,
  options: {
    detectIntent: (segment: string) => ChatIntent;
  },
): DeterministicChatRoute {
  const segments = splitChatInputIntoIntentTexts(input);
  const intents = segments.map((segment) => options.detectIntent(segment));
  const knownIntents = intents.filter((intent) => intent.type !== "UNKNOWN");

  if (segments.length === 0 || intents.length === 0) {
    return {
      confidence: "low",
      intents: [],
      reason: "empty_input",
      segments,
      status: "unhandled",
    };
  }

  if (segments.length >= 2) {
    if (
      knownIntents.length === intents.length &&
      intents.every(canHandleIntentDeterministically)
    ) {
      return {
        confidence: "medium",
        intents,
        reason: "multi_intent_candidate",
        segments,
        status: "candidate",
      };
    }

    return {
      confidence: "low",
      intents,
      reason: "multi_intent_needs_ai",
      segments,
      status: "unhandled",
    };
  }

  const [intent] = intents;
  if (intent && canHandleIntentDeterministically(intent)) {
    return {
      confidence: "high",
      intents: [intent],
      reason: "single_intent_resolved",
      segments,
      status: "handled",
    };
  }

  return {
    confidence: "low",
    intents,
    reason: "single_intent_needs_ai",
    segments,
    status: "unhandled",
  };
}
