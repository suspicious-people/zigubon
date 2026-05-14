import { describe, expect, it } from "vitest";
import {
  getConfirmationDraftForIntent,
  parseConfirmationDecision,
} from "@/features/main/components/chatbot/core/chatbot.confirmation";
import type { ChatbotActionPolicyContext } from "@/features/main/components/chatbot/core/chatbot.action-registry";

function createContext(
  overrides: Partial<ChatbotActionPolicyContext> = {},
): ChatbotActionPolicyContext {
  return {
    activeModal: "none",
    infoModal: {
      open: false,
      payload: null,
      type: null,
    },
    isLoggedIn: false,
    rightPanel: {
      countryId: null,
      issueId: null,
      mode: "issue",
      open: false,
      subIssueId: null,
    },
    speechAnswerEnabled: false,
    voiceModeEnabled: false,
    ...overrides,
  };
}

describe("chatbot confirmation", () => {
  it("문장 읽기 요청은 음성답변이 꺼져 있으면 먼저 켤지 확인한다", () => {
    const draft = getConfirmationDraftForIntent(
      {
        rawInput: "안녕이라고 읽어줘",
        textToRead: "안녕",
        type: "READ_TEXT_ALOUD",
      },
      createContext({ speechAnswerEnabled: false }),
    );

    expect(draft).toMatchObject({
      actionId: "READ_TEXT_ALOUD",
      confirmLabel: "켜고 읽기",
      message: "음성답변이 꺼져 있어요. 음성답변을 켜고 읽어드릴까요?",
    });
  });

  it("문장 읽기 요청은 음성답변이 켜져 있으면 확인하지 않는다", () => {
    const draft = getConfirmationDraftForIntent(
      {
        rawInput: "안녕이라고 읽어줘",
        textToRead: "안녕",
        type: "READ_TEXT_ALOUD",
      },
      createContext({ speechAnswerEnabled: true }),
    );

    expect(draft).toBeNull();
  });

  it("켜고 읽기 응답은 확인으로 처리한다", () => {
    expect(
      parseConfirmationDecision("켜고 읽기", { allowActionEcho: true }),
    ).toBe("confirm");
  });
});
