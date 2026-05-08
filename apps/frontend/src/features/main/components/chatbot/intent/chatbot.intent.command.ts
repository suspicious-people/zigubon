import type { ChatIntent } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import {
  BOT_IDENTITY_REGEX,
  CAPABILITY_HELP_REGEX,
  CLEAR_CHAT_MESSAGES_REGEX,
  CLOSE_CHATBOT_PANEL_REGEX,
  CLOSE_MODAL_REGEX,
  CURRENT_TIME_VIEW_REGEX,
  DISABLE_SPEECH_ANSWER_REGEX,
  DISABLE_VOICE_MODE_REGEX,
  ENABLE_SPEECH_ANSWER_REGEX,
  ENABLE_VOICE_MODE_REGEX,
  GLOBE_VIEW_REGEX,
  GREETING_REGEX,
  LOGOUT_REGEX,
  MAP_VIEW_REGEX,
  MINIMIZE_CHATBOT_PANEL_REGEX,
  PERSONAL_ISSUE_REGEX,
  QUOTED_READ_TEXT_ALOUD_REGEX,
  READ_TEXT_ALOUD_REGEX,
  REQUEST_MICROPHONE_PERMISSION_REGEX,
  REQUEST_NOTIFICATION_PERMISSION_REGEX,
  RESET_GLOBE_VIEW_REGEX,
  THANKS_REGEX,
  WORLD_TOP_ISSUE_REGEX,
} from "@/features/main/components/chatbot/intent/chatbot.intent.regex";

type CommandIntent = Extract<
  ChatIntent,
  {
    type:
      | "BOT_IDENTITY"
      | "CAPABILITY_HELP"
      | "GREETING"
      | "THANKS"
      | "LOGOUT"
      | "CLOSE_CHATBOT_PANEL"
      | "MINIMIZE_CHATBOT_PANEL"
      | "READ_TEXT_ALOUD"
      | "ENABLE_SPEECH_ANSWER"
      | "DISABLE_SPEECH_ANSWER"
      | "ENABLE_VOICE_MODE"
      | "DISABLE_VOICE_MODE"
      | "REQUEST_MICROPHONE_PERMISSION"
      | "REQUEST_NOTIFICATION_PERMISSION"
      | "CLEAR_CHAT_MESSAGES"
      | "MAP_VIEW"
      | "GLOBE_VIEW"
      | "RESET_GLOBE_VIEW"
      | "CURRENT_TIME_VIEW"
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

  if (BOT_IDENTITY_REGEX.test(trimmedInput)) {
    return {
      type: "BOT_IDENTITY",
      rawInput: trimmedInput,
    };
  }

  if (CAPABILITY_HELP_REGEX.test(trimmedInput)) {
    return {
      type: "CAPABILITY_HELP",
      rawInput: trimmedInput,
    };
  }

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

  if (MINIMIZE_CHATBOT_PANEL_REGEX.test(trimmedInput)) {
    return {
      type: "MINIMIZE_CHATBOT_PANEL",
      rawInput: trimmedInput,
    };
  }

  if (CLOSE_CHATBOT_PANEL_REGEX.test(trimmedInput)) {
    return {
      type: "CLOSE_CHATBOT_PANEL",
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

  if (REQUEST_MICROPHONE_PERMISSION_REGEX.test(trimmedInput)) {
    return {
      type: "REQUEST_MICROPHONE_PERMISSION",
      rawInput: trimmedInput,
    };
  }

  if (REQUEST_NOTIFICATION_PERMISSION_REGEX.test(trimmedInput)) {
    return {
      type: "REQUEST_NOTIFICATION_PERMISSION",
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

  if (RESET_GLOBE_VIEW_REGEX.test(trimmedInput)) {
    return {
      type: "RESET_GLOBE_VIEW",
      rawInput: trimmedInput,
    };
  }

  if (CURRENT_TIME_VIEW_REGEX.test(trimmedInput)) {
    return {
      type: "CURRENT_TIME_VIEW",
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
