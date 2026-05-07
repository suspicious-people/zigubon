import type { ChatIntent } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import {
  CLEAR_CHAT_MESSAGES_REGEX,
  CLOSE_MODAL_REGEX,
  DISABLE_SPEECH_ANSWER_REGEX,
  DISABLE_VOICE_MODE_REGEX,
  ENABLE_SPEECH_ANSWER_REGEX,
  ENABLE_VOICE_MODE_REGEX,
  GLOBE_VIEW_REGEX,
  GREETING_REGEX,
  LOGOUT_REGEX,
  MAP_VIEW_REGEX,
  PERSONAL_ISSUE_REGEX,
  QUOTED_READ_TEXT_ALOUD_REGEX,
  READ_TEXT_ALOUD_REGEX,
  THANKS_REGEX,
  WORLD_TOP_ISSUE_REGEX,
} from "@/features/main/components/chatbot/intent/chatbot.intent.regex";

type CommandIntent = Extract<
  ChatIntent,
  {
    type:
      | "GREETING"
      | "THANKS"
      | "LOGOUT"
      | "READ_TEXT_ALOUD"
      | "ENABLE_SPEECH_ANSWER"
      | "DISABLE_SPEECH_ANSWER"
      | "ENABLE_VOICE_MODE"
      | "DISABLE_VOICE_MODE"
      | "CLEAR_CHAT_MESSAGES"
      | "MAP_VIEW"
      | "GLOBE_VIEW"
      | "CLOSE_MODAL"
      | "PERSONAL_ISSUE"
      | "WORLD_TOP_ISSUE";
  }
>;

function parseReadTextAloud(input: string) {
  const trimmedInput = input.trim();
  const match =
    trimmedInput.match(QUOTED_READ_TEXT_ALOUD_REGEX) ??
    trimmedInput.match(READ_TEXT_ALOUD_REGEX);
  const textToRead = match?.[1]?.trim().replace(/\s+/g, " ") ?? "";

  return textToRead || null;
}

export function detectCommandIntent(input: string): CommandIntent | null {
  const trimmedInput = input.trim();

  if (GREETING_REGEX.test(trimmedInput)) {
    return {
      type: "GREETING",
      rawInput: trimmedInput,
    };
  }

  if (THANKS_REGEX.test(trimmedInput)) {
    return {
      type: "THANKS",
      rawInput: trimmedInput,
    };
  }

  if (LOGOUT_REGEX.test(trimmedInput)) {
    return {
      type: "LOGOUT",
      rawInput: trimmedInput,
    };
  }

  const textToRead = parseReadTextAloud(trimmedInput);
  if (textToRead) {
    return {
      type: "READ_TEXT_ALOUD",
      rawInput: trimmedInput,
      textToRead,
    };
  }

  if (ENABLE_SPEECH_ANSWER_REGEX.test(trimmedInput)) {
    return {
      type: "ENABLE_SPEECH_ANSWER",
      rawInput: trimmedInput,
    };
  }

  if (DISABLE_SPEECH_ANSWER_REGEX.test(trimmedInput)) {
    return {
      type: "DISABLE_SPEECH_ANSWER",
      rawInput: trimmedInput,
    };
  }

  if (ENABLE_VOICE_MODE_REGEX.test(trimmedInput)) {
    return {
      type: "ENABLE_VOICE_MODE",
      rawInput: trimmedInput,
    };
  }

  if (DISABLE_VOICE_MODE_REGEX.test(trimmedInput)) {
    return {
      type: "DISABLE_VOICE_MODE",
      rawInput: trimmedInput,
    };
  }

  if (CLEAR_CHAT_MESSAGES_REGEX.test(trimmedInput)) {
    return {
      type: "CLEAR_CHAT_MESSAGES",
      rawInput: trimmedInput,
    };
  }

  if (MAP_VIEW_REGEX.test(trimmedInput)) {
    return {
      type: "MAP_VIEW",
      rawInput: trimmedInput,
    };
  }

  if (GLOBE_VIEW_REGEX.test(trimmedInput)) {
    return {
      type: "GLOBE_VIEW",
      rawInput: trimmedInput,
    };
  }

  if (CLOSE_MODAL_REGEX.test(trimmedInput)) {
    return {
      type: "CLOSE_MODAL",
      rawInput: trimmedInput,
    };
  }

  if (PERSONAL_ISSUE_REGEX.test(trimmedInput)) {
    return {
      type: "PERSONAL_ISSUE",
      rawInput: trimmedInput,
    };
  }

  if (WORLD_TOP_ISSUE_REGEX.test(trimmedInput)) {
    return {
      type: "WORLD_TOP_ISSUE",
      rawInput: trimmedInput,
    };
  }

  return null;
}
