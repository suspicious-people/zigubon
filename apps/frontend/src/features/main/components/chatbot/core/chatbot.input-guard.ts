import type { ChatbotReply } from "@/features/main/components/chatbot/core/chatbot.types";

export const CHATBOT_INPUT_MAX_LENGTH = 200;
export const CHATBOT_INTENT_GUARD_MAX_LENGTH = 120;

type ChatbotInputGuardReason = "max_length" | "long_text";

type ChatbotInputGuardResult =
  | {
      ok: true;
    }
  | {
      ok: false;
      reason: ChatbotInputGuardReason;
      reply: ChatbotReply;
    };

export function checkChatbotInputGuard(input: string): ChatbotInputGuardResult {
  const trimmedInput = input.trim();

  if (trimmedInput.length > CHATBOT_INPUT_MAX_LENGTH) {
    return {
      ok: false,
      reason: "max_length",
      reply: {
        text: `입력은 최대 ${CHATBOT_INPUT_MAX_LENGTH}자까지 가능합니다.\n\n국가, 이슈 번호, 날씨처럼 핵심만 짧게 입력해 주세요.`,
        speechText: `입력은 최대 ${CHATBOT_INPUT_MAX_LENGTH}자까지 가능합니다. 핵심만 짧게 입력해 주세요.`,
      },
    };
  }

  if (trimmedInput.length > CHATBOT_INTENT_GUARD_MAX_LENGTH) {
    return {
      ok: false,
      reason: "long_text",
      reply: {
        text: `요청이 길어요. 국가, 이슈, 날씨 중 무엇을 보고 싶은지 ${CHATBOT_INTENT_GUARD_MAX_LENGTH}자 이내로 짧게 입력해 주세요.`,
        speechText: `요청이 길어요. 무엇을 보고 싶은지 짧게 입력해 주세요.`,
      },
    };
  }

  return {
    ok: true,
  };
}
