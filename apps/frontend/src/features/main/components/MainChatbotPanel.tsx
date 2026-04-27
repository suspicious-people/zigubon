"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MessageCircleMore, Sparkles, X } from "lucide-react";
import { ChatbotComposer } from "@/features/main/components/chatbot/ChatbotComposer";
import { ChatbotMessageList } from "@/features/main/components/chatbot/ChatbotMessageList";
import {
  buildIssueActions,
  buildCountrySelectionReply,
  buildModalReply,
  buildMultiIntentReply,
  buildIssueNotFoundReply,
  buildIssueOpenReply,
  createMessage,
  formatIssueList,
  INFO_MODAL_LABELS,
  INITIAL_MESSAGES,
} from "@/features/main/components/chatbot/chatbot.logic";
import {
  buildCountryCatalog,
  keywordIntentDetector,
} from "@/features/main/components/chatbot/chatbot.intent";
import { resolveChatbotInfoModalRequest } from "@/features/main/components/chatbot/chatbot.modal";
import { splitChatInputIntoIntentTexts } from "@/features/main/components/chatbot/chatbot.multi-intent";
import type { ChatIntent } from "@/features/main/components/chatbot/chatbot.intent.types";
import type {
  ChatAction,
  ChatMessage,
} from "@/features/main/components/chatbot/chatbot.types";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/store/ui-store";

export function MainChatbotPanel() {
  const openInfoModal = useUiStore((state) => state.openInfoModal);
  const requestCountryFocus = useUiStore((state) => state.requestCountryFocus);
  const requestIssueFocus = useUiStore((state) => state.requestIssueFocus);
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [activeCountryId, setActiveCountryId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const countryCatalog = useMemo(() => buildCountryCatalog(), []);
  const countryCatalogById = useMemo(
    () =>
      new Map(
        countryCatalog.map((country) => [country.countryId, country] as const),
      ),
    [countryCatalog],
  );

  useEffect(() => {
    if (!isOpen || !messageListRef.current) {
      return;
    }

    messageListRef.current.scrollTo({
      top: messageListRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [isOpen, messages]);

  const detectIntent = (rawInput: string) =>
    keywordIntentDetector.detect(rawInput, {
      activeCountryId,
      countryCatalog,
      countryCatalogById,
    });

  const runIntent = (
    intent: ChatIntent,
  ): {
    botReply: Pick<ChatMessage, "text" | "actions">;
    handled: boolean;
  } => {
    const infoModalRequest = resolveChatbotInfoModalRequest(intent);
    let botReply: Pick<ChatMessage, "text" | "actions">;
    let handled = false;

    if (intent.type === "COUNTRY_ISSUE_DETAIL") {
      if (!intent.country) {
        botReply = buildCountrySelectionReply();
      } else if (intent.issue && intent.issueNumber) {
        requestIssueFocus({
          countryId: intent.country.countryId,
          issueId: intent.issue.id,
        });
        setActiveCountryId(intent.country.countryId);
        botReply = buildIssueOpenReply(
          intent.country,
          intent.issue,
          intent.issueNumber,
        );
        handled = true;
      } else {
        requestCountryFocus({
          countryId: intent.country.countryId,
        });
        setActiveCountryId(intent.country.countryId);
        botReply = buildIssueNotFoundReply(intent.country);
        handled = true;
      }
    } else if (intent.type === "COUNTRY_ISSUE_LIST") {
      if (!intent.country) {
        botReply = buildCountrySelectionReply();
      } else {
        requestCountryFocus({
          countryId: intent.country.countryId,
        });
        setActiveCountryId(intent.country.countryId);
        botReply = {
          text: formatIssueList(
            intent.country.countryName,
            intent.country.issues,
          ),
          actions: buildIssueActions(intent.country),
        };
        handled = true;
      }
    } else {
      botReply = buildModalReply(intent);
      handled =
        intent.type === "PERSONAL_ISSUE" ||
        intent.type === "WORLD_TOP_ISSUE" ||
        (intent.type === "WEATHER" && !intent.needsLocation);
    }

    if (infoModalRequest) {
      openInfoModal(infoModalRequest.type, infoModalRequest.payload);
    }

    return {
      botReply,
      handled,
    };
  };

  const submitChatInput = (rawInput: string) => {
    const trimmedInput = rawInput.trim();

    if (!trimmedInput) {
      return;
    }

    const userMessage = createMessage("user", trimmedInput);
    const splitInputs = splitChatInputIntoIntentTexts(trimmedInput);

    if (splitInputs.length >= 2) {
      const currentInput = splitInputs[0];
      const pendingInput = splitInputs[1];
      const currentIntent = detectIntent(currentInput);
      const pendingIntent = detectIntent(pendingInput);

      if (
        currentIntent.type !== "UNKNOWN" &&
        pendingIntent.type !== "UNKNOWN"
      ) {
        const currentResult = runIntent(currentIntent);
        const multiReply = buildMultiIntentReply({
          currentIntent,
          pendingIntent,
          pendingInputText: pendingInput,
          currentReply: currentResult.botReply,
          currentHandled: currentResult.handled,
        });
        const botMessage = createMessage(
          "bot",
          multiReply.text,
          multiReply.actions,
        );

        setMessages((current) => [...current, userMessage, botMessage]);
        setInput("");
        return;
      }
    }

    const intent = detectIntent(trimmedInput);
    const result = runIntent(intent);
    const botMessage = createMessage(
      "bot",
      result.botReply.text,
      result.botReply.actions,
    );

    setMessages((current) => [...current, userMessage, botMessage]);
    setInput("");
  };

  const handleSubmit = () => {
    submitChatInput(input);
  };

  const handleActionClick = (action: ChatAction) => {
    if (action.kind === "info-modal") {
      openInfoModal(action.infoModalType, action.infoModalPayload);
      const weatherLocationName =
        action.infoModalPayload?.weatherLocationName?.trim() || null;
      setMessages((current) => [
        ...current,
        createMessage(
          "bot",
          weatherLocationName
            ? `${weatherLocationName} 기준으로 ${INFO_MODAL_LABELS[action.infoModalType]} 모달을 다시 열었어요.`
            : `${INFO_MODAL_LABELS[action.infoModalType]} 모달을 열었어요. 화면 연결 흐름이 자연스러운지 같이 확인해보면 됩니다.`,
        ),
      ]);
      return;
    }

    if (action.kind === "follow-up-intent") {
      submitChatInput(action.inputText);
      return;
    }

    requestIssueFocus({
      countryId: action.countryId,
      issueId: action.issueId,
    });
    setActiveCountryId(action.countryId);
    setMessages((current) => [
      ...current,
      createMessage(
        "bot",
        `${action.countryName}의 "${action.issueTitle}" 이슈를 열었어요. 오른쪽 패널에서 상세 내용을 확인할 수 있어요.`,
      ),
    ]);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        className={cn(
          "pointer-events-auto fixed bottom-4 left-4 z-50 inline-flex items-center gap-3 rounded-full border border-sky-300/25 bg-slate-950/80 px-4 py-3 text-sm font-semibold text-white shadow-[0_18px_45px_rgba(8,15,35,0.45)] backdrop-blur-xl transition-all hover:-translate-y-0.5 hover:bg-slate-900/90 sm:bottom-6 sm:left-6",
          isOpen && "bg-sky-500/20",
        )}
        aria-expanded={isOpen}
        aria-controls="main-chatbot-panel"
      >
        <MessageCircleMore className="h-4 w-4 text-sky-200" />
        <span>{isOpen ? "챗봇 닫기" : "챗봇 열기"}</span>
      </button>

      <section
        id="main-chatbot-panel"
        className={cn(
          "pointer-events-auto fixed left-4 top-[9.75rem] bottom-24 z-40 flex w-[calc(100%-2rem)] max-w-sm flex-col overflow-hidden rounded-[1.75rem] border border-white/15 bg-slate-950/78 text-white shadow-[0_24px_70px_rgba(3,8,20,0.52)] backdrop-blur-xl transition-all duration-200 sm:left-6 sm:top-[13rem] sm:bottom-8 sm:w-[24rem]",
          isOpen
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-4 opacity-0",
        )}
      >
        <div className="border-b border-white/10 bg-white/5 px-4 py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-400/15 text-sky-100">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold">지구본 챗봇</p>
                <p className="text-xs text-white/65">
                  입력 UI와 모달 호출 흐름을 테스트하는 화면
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="rounded-full border border-white/10 bg-white/5 p-2 text-white/75 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="챗봇 닫기"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <ChatbotMessageList
          messages={messages}
          onActionClick={handleActionClick}
          messageListRef={messageListRef}
        />

        <ChatbotComposer
          input={input}
          onInputChange={setInput}
          onSubmit={handleSubmit}
        />
      </section>
    </>
  );
}
