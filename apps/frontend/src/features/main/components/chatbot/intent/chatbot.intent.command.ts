import type { ChatIntent } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import {
  BOT_IDENTITY_REGEX,
  BOT_STATUS_REGEX,
  CAPABILITY_HELP_REGEX,
  CLEAR_CHAT_MESSAGES_REGEX,
  CLOSE_CHATBOT_PANEL_REGEX,
  CLOSE_MODAL_REGEX,
  CURRENT_TIME_VIEW_REGEX,
  DINNER_MENU_REGEX,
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
  PLAY_RELATED_VIDEO_REGEX,
  QUOTED_READ_TEXT_ALOUD_REGEX,
  READ_TEXT_ALOUD_REGEX,
  REQUEST_MICROPHONE_PERMISSION_REGEX,
  REQUEST_NOTIFICATION_PERMISSION_REGEX,
  RESET_GLOBE_VIEW_REGEX,
  SHOW_RELATED_VIDEO_LIST_REGEX,
  THANKS_REGEX,
} from "@/features/main/components/chatbot/intent/chatbot.intent.regex";
import { parseOrdinalIndex } from "@/features/main/components/chatbot/intent/chatbot.reference-resolver";

type CommandIntent = Extract<
  ChatIntent,
  {
    type:
      | "BOT_IDENTITY"
      | "BOT_STATUS"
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
      | "DINNER_MENU"
      | "PLAY_RELATED_VIDEO"
      | "SHOW_RELATED_VIDEO_LIST"
      | "MAP_VIEW"
      | "GLOBE_VIEW"
      | "RESET_GLOBE_VIEW"
      | "CURRENT_TIME_VIEW"
      | "CLOSE_MODAL"
      | "PERSONAL_ISSUE";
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

function parseRelatedVideoNumber(input: string) {
  const normalizedInput = input.trim();
  const compactInput = normalizedInput.replace(/\s+/g, "");
  const secondVideoVoiceMatch = normalizedInput.match(
    /(?:^|[^\d])(이\s*번|이번)\s*(?:유튜브|youtube|영상|동영상|비디오|video)/i,
  );
  const numericBeforeVideoMatch = normalizedInput.match(
    /(?:^|[^\d])(\d{1,3})\s*(?:번\s*)?(?:유튜브|youtube|영상|동영상|비디오|video)/i,
  );
  const numericAfterVideoMatch = normalizedInput.match(
    /(?:유튜브|youtube|영상|동영상|비디오|video).{0,12}?(\d{1,3})\s*(?:번|번째)?/i,
  );
  const numericValue =
    numericBeforeVideoMatch?.[1] ?? numericAfterVideoMatch?.[1];

  if (secondVideoVoiceMatch || compactInput.includes("이번영상")) {
    return 2;
  }

  if (numericValue) {
    return Number(numericValue);
  }

  return parseOrdinalIndex(
    normalizedInput.replace(
      /(유튜브|youtube|영상|동영상|비디오|video)/gi,
      "항목",
    ),
  );
}

function parseRelatedVideoPlaybackMode(
  input: string,
): "inline" | "modal" | "close-modal" {
  if (
    /(닫아줘|닫아 줘|닫아|꺼줘|꺼 줘|꺼|멈춰줘|멈춰 줘|멈춰|중지|정지|스톱|stop|종료|나가줘|나가 줘|나가|풀어줘|풀어 줘|풀어|작게|줄여줘|줄여 줘|원래대로)/i.test(
      input,
    )
  ) {
    return "close-modal";
  }

  return "modal";
}

export function detectCommandIntent(input: string): CommandIntent | null {
  const trimmedInput = input.trim();

  if (BOT_IDENTITY_REGEX.test(trimmedInput)) {
    return {
      type: "BOT_IDENTITY",
      rawInput: trimmedInput,
    };
  }

  if (BOT_STATUS_REGEX.test(trimmedInput)) {
    return {
      type: "BOT_STATUS",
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

  if (CLEAR_CHAT_MESSAGES_REGEX.test(trimmedInput)) {
    return {
      type: "CLEAR_CHAT_MESSAGES",
      rawInput: trimmedInput,
    };
  }

  if (DINNER_MENU_REGEX.test(trimmedInput)) {
    return {
      type: "DINNER_MENU",
      rawInput: trimmedInput,
    };
  }

  if (SHOW_RELATED_VIDEO_LIST_REGEX.test(trimmedInput)) {
    return {
      type: "SHOW_RELATED_VIDEO_LIST",
      rawInput: trimmedInput,
    };
  }

  if (PLAY_RELATED_VIDEO_REGEX.test(trimmedInput)) {
    return {
      type: "PLAY_RELATED_VIDEO",
      playbackMode: parseRelatedVideoPlaybackMode(trimmedInput),
      rawInput: trimmedInput,
      videoNumber: parseRelatedVideoNumber(trimmedInput),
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

  return null;
}
