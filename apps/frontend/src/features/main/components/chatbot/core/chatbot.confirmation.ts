import type { ChatIntent } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import {
  getConfirmationPolicyForIntent,
  type ChatbotActionId,
  type ChatbotActionPolicyContext,
} from "@/features/main/components/chatbot/core/chatbot.action-registry";
import type {
  ChatbotConfirmationDecision,
  ChatMessage,
} from "@/features/main/components/chatbot/core/chatbot.types";

export type ConfirmationRequiredAction = Extract<
  ChatbotActionId,
  "CLEAR_CHAT_MESSAGES" | "DISABLE_VOICE_MODE" | "LOGOUT" | "READ_TEXT_ALOUD"
>;

export type ChatbotConfirmationDraft = {
  actionId: ConfirmationRequiredAction;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  cancelText?: string;
};

export type PendingChatbotConfirmation = ChatbotConfirmationDraft & {
  id: string;
  intent: ChatIntent;
  requestedAt: string;
};

const CONFIRMATION_ACCEPT_REGEX =
  /^(응|ㅇㅇ|어|네|넵|넹|예|옙|확인|좋아|그래|진행|실행|해줘|해)[\s.!?~]*$/i;
const CONFIRMATION_ACTION_ACCEPT_REGEX =
  /^(닫기|닫아|닫아줘|지우기|지워|지워줘|삭제|삭제해줘|정리|정리해줘|초기화|초기화해줘|비워|비워줘|끄기|꺼|꺼줘|켜기|켜|켜줘|읽기|읽어|읽어줘|켜고\s*읽기|켜고\s*읽어줘|로그아웃)[\s.!?~]*$/i;
const CONFIRMATION_CANCEL_REGEX =
  /^(아니|ㄴㄴ|아니요|취소|그만|멈춰|하지마|안돼|보류|나중에)[\s.!?~]*$/i;

export function createPendingConfirmation(
  intent: ChatIntent,
  draft: ChatbotConfirmationDraft,
): PendingChatbotConfirmation {
  return {
    ...draft,
    id: `confirm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    intent,
    requestedAt: new Date().toISOString(),
  };
}

export function getConfirmationDraftForIntent(
  intent: ChatIntent,
  context: ChatbotActionPolicyContext,
): ChatbotConfirmationDraft | null {
  const policy = getConfirmationPolicyForIntent(intent, context);
  return policy?.confirmationRequired
    ? {
        actionId: policy.actionId as ConfirmationRequiredAction,
        message: policy.message,
        confirmLabel: policy.confirmLabel,
        cancelLabel: policy.cancelLabel,
        cancelText: policy.cancelText,
      }
    : null;
}

export function parseConfirmationDecision(
  input: string,
  options?: {
    allowActionEcho?: boolean;
  },
): ChatbotConfirmationDecision | null {
  const normalizedInput = input.trim();
  if (!normalizedInput) {
    return null;
  }

  if (CONFIRMATION_ACCEPT_REGEX.test(normalizedInput)) {
    return "confirm";
  }

  if (
    options?.allowActionEcho &&
    CONFIRMATION_ACTION_ACCEPT_REGEX.test(normalizedInput)
  ) {
    return "confirm";
  }

  if (CONFIRMATION_CANCEL_REGEX.test(normalizedInput)) {
    return "cancel";
  }

  return null;
}

export function buildConfirmationReply(
  pending: PendingChatbotConfirmation,
): Pick<ChatMessage, "text" | "actions" | "speechText"> {
  return {
    text: pending.message,
    speechText: pending.message,
    actions: [
      {
        kind: "confirmation-response",
        label: pending.confirmLabel,
        confirmationId: pending.id,
        decision: "confirm",
      },
      {
        kind: "confirmation-response",
        label: pending.cancelLabel ?? "취소",
        confirmationId: pending.id,
        decision: "cancel",
      },
    ],
  };
}

export function buildConfirmationReminderReply(
  pending: PendingChatbotConfirmation,
): Pick<ChatMessage, "text" | "actions" | "speechText"> {
  return buildConfirmationReply({
    ...pending,
    message: `${pending.message}\n\n계속하려면 "${pending.confirmLabel}", 중단하려면 "${pending.cancelLabel ?? "취소"}"라고 답해 주세요.`,
  });
}

export function buildConfirmationCancelledReply(
  pending: PendingChatbotConfirmation,
): Pick<ChatMessage, "text" | "speechText"> {
  const text = pending.cancelText ?? "요청을 취소했습니다.";
  return {
    text,
    speechText: text,
  };
}

export function buildNoPendingConfirmationReply(): Pick<
  ChatMessage,
  "text" | "speechText"
> {
  return {
    text: "지금은 확인을 기다리는 요청이 없습니다.",
    speechText: "지금은 확인을 기다리는 요청이 없습니다.",
  };
}
