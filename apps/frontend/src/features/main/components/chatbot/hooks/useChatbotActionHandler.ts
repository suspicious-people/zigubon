import { useCallback, type Dispatch, type SetStateAction } from "react";
import {
  createMessage,
  INFO_MODAL_LABELS,
} from "@/features/main/components/chatbot/core/chatbot.logic";
import type { ChatbotRecentWeatherContext } from "@/features/main/components/chatbot/core/chatbot.context";
import type {
  ChatAction,
  ChatbotRequest,
  ChatMessage,
} from "@/features/main/components/chatbot/core/chatbot.types";
import {
  buildRecentWeatherContext,
  buildWeatherLocationFocus,
  buildWeatherModalPayload,
  formatWeatherLocationLabel,
} from "@/features/main/components/chatbot/ui/chatbot.weather-ui";
import type {
  InfoModalPayload,
  InfoModalState,
  InfoModalType,
  PendingIssueFocus,
  PendingMapLocationFocus,
  PendingSubIssueFocus,
  RightPanelState,
} from "@/store/ui-store";

type UseChatbotActionHandlerParams = {
  closeInfoModal: () => void;
  infoModal: InfoModalState;
  openInfoModal: (type: InfoModalType, payload?: InfoModalPayload) => void;
  openSubIssueRightPanel: (payload: PendingSubIssueFocus) => void;
  rememberExecutedAction: (
    actionId: string,
    params?: Record<string, unknown>,
  ) => void;
  rememberWeatherContext: (context: ChatbotRecentWeatherContext) => void;
  requestIssueFocus: (payload: PendingIssueFocus) => void;
  requestMapLocationFocus: (payload: PendingMapLocationFocus) => void;
  requestSubIssueFocus: (payload: PendingSubIssueFocus) => void;
  rightPanel: RightPanelState;
  setActiveCountryId: (countryId: string) => void;
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  speakChatbotReply: (text: string | null | undefined) => Promise<void>;
  submitChatRequest: (request: ChatbotRequest) => Promise<void>;
};

function appendBotMessage(
  text: string,
  speechText: string | undefined,
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>,
  speakChatbotReply: (text: string | null | undefined) => Promise<void>,
) {
  const botMessage = createMessage("bot", text, undefined, {
    speechText,
  });
  setMessages((current) => [...current, botMessage]);
  console.info("TTS가 읽어야 하는 문장:", botMessage.speechText ?? "(없음)");
  void speakChatbotReply(botMessage.speechText);
}

export function useChatbotActionHandler({
  closeInfoModal,
  infoModal,
  openInfoModal,
  openSubIssueRightPanel,
  rememberExecutedAction,
  rememberWeatherContext,
  requestIssueFocus,
  requestMapLocationFocus,
  requestSubIssueFocus,
  rightPanel,
  setActiveCountryId,
  setMessages,
  speakChatbotReply,
  submitChatRequest,
}: UseChatbotActionHandlerParams) {
  return useCallback(
    (action: ChatAction) => {
      if (action.kind === "confirmation-response") {
        void submitChatRequest({
          message: action.decision === "confirm" ? "확인" : "취소",
          source: "TEXT",
        });
        return;
      }

      if (action.kind === "info-modal") {
        openInfoModal(action.infoModalType, action.infoModalPayload);
        rememberExecutedAction("OPEN_INFO_MODAL", {
          type: action.infoModalType,
        });
        const weatherLocationName =
          action.infoModalPayload?.weatherLocationName?.trim() || null;
        const weatherLocation =
          action.infoModalPayload?.weatherResolvedLocation ?? null;
        if (action.infoModalType === "weather" && weatherLocation) {
          rememberWeatherContext(
            buildRecentWeatherContext({
              location: weatherLocation,
              locationName: weatherLocationName,
              query: weatherLocationName,
              summaryText: null,
            }),
          );
        }
        const text = weatherLocationName
          ? `${weatherLocationName} 기준 ${INFO_MODAL_LABELS[action.infoModalType]}를 다시 표시했습니다.`
          : `${INFO_MODAL_LABELS[action.infoModalType]}를 다시 표시했습니다.`;
        appendBotMessage(text, text, setMessages, speakChatbotReply);
        return;
      }

      if (action.kind === "follow-up-intent") {
        void submitChatRequest({
          message: action.inputText,
          source: "TEXT",
        });
        return;
      }

      if (action.kind === "weather-location-select") {
        const resolvedLocationLabel = formatWeatherLocationLabel(
          action.location,
        );
        const selectedLocationLabel = action.label || resolvedLocationLabel;
        const payload = buildWeatherModalPayload(action.location, action.query);
        const datedPayload = {
          ...payload,
          weatherSelectedDateKey: action.dateKey ?? null,
        };

        requestMapLocationFocus(
          buildWeatherLocationFocus(action.location, selectedLocationLabel),
        );
        openInfoModal("weather", datedPayload);
        rememberExecutedAction("OPEN_WEATHER_MODAL", {
          locationName: selectedLocationLabel,
          selectedDateKey: action.dateKey ?? null,
        });
        rememberWeatherContext(
          buildRecentWeatherContext({
            location: action.location,
            locationName: selectedLocationLabel,
            query: action.query,
            summaryText: null,
          }),
        );

        const dateLabel = action.dateLabel ? `${action.dateLabel} ` : "";
        const text = `${selectedLocationLabel} ${dateLabel}날씨를 표시했습니다.`;
        appendBotMessage(text, text, setMessages, speakChatbotReply);
        return;
      }

      if (action.kind === "subissue-focus") {
        const shouldSwitchSubIssueInPlace =
          rightPanel.countryId === action.countryId &&
          rightPanel.issueId === action.issueId &&
          rightPanel.mode === "subissue";
        const payload = {
          countryId: action.countryId,
          issueId: action.issueId,
          subIssueId: action.subIssueId,
        };

        if (!shouldSwitchSubIssueInPlace) {
          requestSubIssueFocus(payload);
        }
        openSubIssueRightPanel(payload);
        rememberExecutedAction("OPEN_SUB_ISSUE_DETAIL", {
          countryId: action.countryId,
          issueId: action.issueId,
          subIssueId: action.subIssueId,
        });
        if (infoModal.open && infoModal.type === "weather") {
          closeInfoModal();
        }
        setActiveCountryId(action.countryId);
        const text = `${action.countryName}의 "${action.issueTitle}" 이슈에서 "${action.subIssueTitle}" 하위 이슈를 열었습니다. 오른쪽 패널에서 상세 내용을 확인할 수 있어요.`;
        const speechText = `${action.issueTitle}의 ${action.subIssueTitle} 하위 이슈를 열었습니다.`;
        appendBotMessage(text, speechText, setMessages, speakChatbotReply);
        return;
      }

      requestIssueFocus({
        countryId: action.countryId,
        issueId: action.issueId,
        openSubIssueList: true,
      });
      rememberExecutedAction("OPEN_ISSUE_DETAIL", {
        countryId: action.countryId,
        issueId: action.issueId,
      });
      if (infoModal.open && infoModal.type === "weather") {
        closeInfoModal();
      }
      setActiveCountryId(action.countryId);
      const text = `${action.countryName}의 "${action.issueTitle}" 이슈를 열었습니다. 오른쪽 패널에서 상세 내용을 확인할 수 있어요.`;
      const speechText = `${action.countryName}의 ${action.issueTitle} 이슈를 열었습니다.`;
      appendBotMessage(text, speechText, setMessages, speakChatbotReply);
    },
    [
      closeInfoModal,
      infoModal.open,
      infoModal.type,
      openInfoModal,
      rememberExecutedAction,
      rememberWeatherContext,
      requestIssueFocus,
      requestMapLocationFocus,
      requestSubIssueFocus,
      openSubIssueRightPanel,
      rightPanel,
      setActiveCountryId,
      setMessages,
      speakChatbotReply,
      submitChatRequest,
    ],
  );
}
