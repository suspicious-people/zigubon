"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MessageCircleMore, Sparkles, X } from "lucide-react";
import { ChatbotComposer } from "@/features/main/components/chatbot/ChatbotComposer";
import { ChatbotMessageList } from "@/features/main/components/chatbot/ChatbotMessageList";
import {
  buildCountryCatalog,
  buildIssueActions,
  buildIssueNotFoundReply,
  buildIssueOpenReply,
  buildModalReply,
  createMessage,
  formatIssueList,
  getCountryFromContext,
  hasCountryContextIntent,
  INFO_MODAL_LABELS,
  INITIAL_MESSAGES,
  isCountryListIntent,
  isIssueIntent,
  resolveCountryFromInput,
  resolveIssueFromInput,
} from "@/features/main/components/chatbot/chatbot.logic";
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

  const handleSubmit = () => {
    const trimmedInput = input.trim();

    if (!trimmedInput) {
      return;
    }

    const userMessage = createMessage("user", trimmedInput);
    const resolvedCountry = resolveCountryFromInput(
      trimmedInput,
      countryCatalog,
    );
    const contextualCountry =
      resolvedCountry ??
      getCountryFromContext(activeCountryId, countryCatalogById);
    let botReply: Pick<ChatMessage, "text" | "actions">;

    if (
      contextualCountry &&
      hasCountryContextIntent(trimmedInput, Boolean(resolvedCountry))
    ) {
      const matchedIssue = resolveIssueFromInput(
        trimmedInput,
        contextualCountry.issues,
      );

      if (matchedIssue.issue && matchedIssue.issueNumber) {
        requestIssueFocus({
          countryId: contextualCountry.countryId,
          issueId: matchedIssue.issue.id,
        });
        setActiveCountryId(contextualCountry.countryId);
        botReply = buildIssueOpenReply(
          contextualCountry,
          matchedIssue.issue,
          matchedIssue.issueNumber,
        );
      } else if (resolvedCountry && isIssueIntent(trimmedInput)) {
        requestCountryFocus({
          countryId: contextualCountry.countryId,
        });
        setActiveCountryId(contextualCountry.countryId);
        botReply = buildIssueNotFoundReply(contextualCountry);
      } else if (resolvedCountry || isCountryListIntent(trimmedInput)) {
        requestCountryFocus({
          countryId: contextualCountry.countryId,
        });
        setActiveCountryId(contextualCountry.countryId);
        botReply = {
          text: formatIssueList(
            contextualCountry.countryName,
            contextualCountry.issues,
          ),
          actions: buildIssueActions(contextualCountry),
        };
      } else {
        botReply = buildModalReply(trimmedInput);
      }
    } else if (
      !contextualCountry &&
      isIssueIntent(trimmedInput) &&
      !resolvedCountry &&
      !trimmedInput.includes("날씨")
    ) {
      botReply = {
        text: '어느 나라의 이슈를 볼지 먼저 알려주면 바로 연결할 수 있어요. 예를 들어 "미국이 궁금해" 또는 "일본 2번 이슈 보여줘"처럼 말해 주세요.',
      };
    } else {
      botReply = buildModalReply(trimmedInput);
    }

    const botMessage = createMessage("bot", botReply.text, botReply.actions);

    setMessages((current) => [...current, userMessage, botMessage]);
    setInput("");
  };

  const handleActionClick = (action: ChatAction) => {
    if (action.kind === "info-modal") {
      openInfoModal(action.infoModalType);
      setMessages((current) => [
        ...current,
        createMessage(
          "bot",
          `${INFO_MODAL_LABELS[action.infoModalType]} 모달을 열었어요. 화면 연결 흐름이 자연스러운지 같이 확인해보면 됩니다.`,
        ),
      ]);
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
