import type { ChatIntent } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import type {
  ActiveModal,
  InfoModalState,
  RightPanelState,
} from "@/store/ui-store";

export type ChatbotActionId =
  | "CLOSE_ACTIVE_SURFACE"
  | "CLOSE_CHATBOT_PANEL"
  | "MINIMIZE_CHATBOT_PANEL"
  | "CLOSE_MODAL_WITH_DIRTY_FORM"
  | "CLEAR_CHAT_MESSAGES"
  | "ENABLE_VOICE_MODE"
  | "DISABLE_VOICE_MODE"
  | "ENABLE_SPEECH_ANSWER"
  | "DISABLE_SPEECH_ANSWER"
  | "REQUEST_MICROPHONE_PERMISSION"
  | "REQUEST_NOTIFICATION_PERMISSION"
  | "READ_TEXT_ALOUD"
  | "LOGOUT"
  | "OPEN_COUNTRY_ISSUES"
  | "OPEN_INFO_MODAL"
  | "OPEN_ISSUE_DETAIL"
  | "RESET_GLOBE_VIEW"
  | "CURRENT_TIME_VIEW"
  | "OPEN_SUB_ISSUE_DETAIL"
  | "OPEN_SUB_ISSUE_LIST"
  | "OPEN_WEATHER_MODAL";

export type ChatbotActionRiskLevel = "low" | "medium" | "high";

export type ChatbotActionPolicy = {
  actionId: ChatbotActionId;
  confirmationRequired: boolean;
  riskLevel: ChatbotActionRiskLevel;
};

export type ChatbotConfirmationPolicy = ChatbotActionPolicy & {
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  cancelText?: string;
};

export type ChatbotActionPolicyContext = {
  activeModal: ActiveModal;
  infoModal: InfoModalState;
  isLoggedIn: boolean;
  rightPanel: RightPanelState;
  voiceModeEnabled: boolean;
};

export const CHATBOT_ACTION_REGISTRY = {
  CLOSE_ACTIVE_SURFACE: {
    actionId: "CLOSE_ACTIVE_SURFACE",
    confirmationRequired: false,
    riskLevel: "low",
  },
  CLOSE_CHATBOT_PANEL: {
    actionId: "CLOSE_CHATBOT_PANEL",
    confirmationRequired: false,
    riskLevel: "low",
  },
  MINIMIZE_CHATBOT_PANEL: {
    actionId: "MINIMIZE_CHATBOT_PANEL",
    confirmationRequired: false,
    riskLevel: "low",
  },
  CLOSE_MODAL_WITH_DIRTY_FORM: {
    actionId: "CLOSE_MODAL_WITH_DIRTY_FORM",
    confirmationRequired: true,
    riskLevel: "medium",
  },
  CLEAR_CHAT_MESSAGES: {
    actionId: "CLEAR_CHAT_MESSAGES",
    confirmationRequired: true,
    riskLevel: "medium",
  },
  DISABLE_VOICE_MODE: {
    actionId: "DISABLE_VOICE_MODE",
    confirmationRequired: true,
    riskLevel: "medium",
  },
  ENABLE_VOICE_MODE: {
    actionId: "ENABLE_VOICE_MODE",
    confirmationRequired: false,
    riskLevel: "low",
  },
  ENABLE_SPEECH_ANSWER: {
    actionId: "ENABLE_SPEECH_ANSWER",
    confirmationRequired: false,
    riskLevel: "low",
  },
  DISABLE_SPEECH_ANSWER: {
    actionId: "DISABLE_SPEECH_ANSWER",
    confirmationRequired: false,
    riskLevel: "low",
  },
  REQUEST_MICROPHONE_PERMISSION: {
    actionId: "REQUEST_MICROPHONE_PERMISSION",
    confirmationRequired: false,
    riskLevel: "low",
  },
  REQUEST_NOTIFICATION_PERMISSION: {
    actionId: "REQUEST_NOTIFICATION_PERMISSION",
    confirmationRequired: false,
    riskLevel: "low",
  },
  READ_TEXT_ALOUD: {
    actionId: "READ_TEXT_ALOUD",
    confirmationRequired: false,
    riskLevel: "low",
  },
  LOGOUT: {
    actionId: "LOGOUT",
    confirmationRequired: true,
    riskLevel: "high",
  },
  OPEN_COUNTRY_ISSUES: {
    actionId: "OPEN_COUNTRY_ISSUES",
    confirmationRequired: false,
    riskLevel: "low",
  },
  OPEN_INFO_MODAL: {
    actionId: "OPEN_INFO_MODAL",
    confirmationRequired: false,
    riskLevel: "low",
  },
  OPEN_ISSUE_DETAIL: {
    actionId: "OPEN_ISSUE_DETAIL",
    confirmationRequired: false,
    riskLevel: "low",
  },
  RESET_GLOBE_VIEW: {
    actionId: "RESET_GLOBE_VIEW",
    confirmationRequired: false,
    riskLevel: "low",
  },
  CURRENT_TIME_VIEW: {
    actionId: "CURRENT_TIME_VIEW",
    confirmationRequired: false,
    riskLevel: "low",
  },
  OPEN_SUB_ISSUE_DETAIL: {
    actionId: "OPEN_SUB_ISSUE_DETAIL",
    confirmationRequired: false,
    riskLevel: "low",
  },
  OPEN_SUB_ISSUE_LIST: {
    actionId: "OPEN_SUB_ISSUE_LIST",
    confirmationRequired: false,
    riskLevel: "low",
  },
  OPEN_WEATHER_MODAL: {
    actionId: "OPEN_WEATHER_MODAL",
    confirmationRequired: false,
    riskLevel: "low",
  },
} satisfies Record<ChatbotActionId, ChatbotActionPolicy>;

export function getConfirmationPolicyForIntent(
  intent: ChatIntent,
  context: ChatbotActionPolicyContext,
): ChatbotConfirmationPolicy | null {
  if (intent.type === "LOGOUT") {
    if (!context.isLoggedIn) {
      return null;
    }

    return {
      ...CHATBOT_ACTION_REGISTRY.LOGOUT,
      message: "로그아웃할까요?",
      confirmLabel: "로그아웃",
      cancelText: "로그아웃을 취소했습니다.",
    };
  }

  if (intent.type === "DISABLE_VOICE_MODE") {
    if (!context.voiceModeEnabled) {
      return null;
    }

    return {
      ...CHATBOT_ACTION_REGISTRY.DISABLE_VOICE_MODE,
      message: "음성모드를 끌까요?",
      confirmLabel: "끄기",
      cancelText: "음성모드 끄기를 취소했습니다.",
    };
  }

  if (intent.type === "CLEAR_CHAT_MESSAGES") {
    return {
      ...CHATBOT_ACTION_REGISTRY.CLEAR_CHAT_MESSAGES,
      message: "채팅 기록을 모두 지울까요?",
      confirmLabel: "지우기",
      cancelText: "채팅 기록 삭제를 취소했습니다.",
    };
  }

  if (intent.type === "CLOSE_MODAL") {
    const hasClosableSurface =
      context.infoModal.open ||
      context.activeModal !== "none" ||
      context.rightPanel.open ||
      context.rightPanel.issueId !== null ||
      context.rightPanel.subIssueId !== null;

    if (!hasClosableSurface) {
      return null;
    }

    const mayLoseInput =
      context.activeModal === "signup_step1" ||
      context.activeModal === "signup_step2" ||
      context.activeModal === "signup_step3" ||
      context.activeModal === "mypage";

    return {
      ...CHATBOT_ACTION_REGISTRY.CLOSE_MODAL_WITH_DIRTY_FORM,
      message: mayLoseInput
        ? "작성 중인 내용이 사라질 수 있어요. 닫을까요?"
        : "열려 있는 창을 닫을까요?",
      confirmLabel: "닫기",
      cancelText: "닫기를 취소했습니다.",
    };
  }

  return null;
}
