import type { ChatIntent } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import type { InfoModalPayload, InfoModalType } from "@/store/ui-store";

export type ChatbotInfoModalRequest = {
  type: InfoModalType;
  payload?: InfoModalPayload;
};

export function resolveChatbotInfoModalRequest(
  intent: ChatIntent,
): ChatbotInfoModalRequest | null {
  if (intent.type === "PERSONAL_ISSUE") {
    return {
      type: "personalized_issues",
    };
  }

  if (intent.type === "WORLD_TOP_ISSUE") {
    return {
      type: "world_top_issues",
    };
  }

  if (intent.type === "WEATHER" && !intent.needsLocation) {
    return {
      type: "weather",
      payload: {
        weatherLocationName: intent.locationName,
        weatherSelectedDateKey: intent.dateKey,
      },
    };
  }

  return null;
}
