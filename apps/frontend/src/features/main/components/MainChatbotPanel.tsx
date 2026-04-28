"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { MessageCircleMore, Sparkles, X } from "lucide-react";
import { parseChatIntentWithAi } from "@/features/main/components/chatbot/chatbot.ai.api";
import type { LlmIntentAction } from "@/features/main/components/chatbot/chatbot.ai.types";
import { ChatbotComposer } from "@/features/main/components/chatbot/ChatbotComposer";
import { ChatbotMessageList } from "@/features/main/components/chatbot/ChatbotMessageList";
import { VoiceConversationPanel } from "@/features/main/components/chatbot/VoiceConversationPanel";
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
import type {
  ChatIntent,
  IntentType,
} from "@/features/main/components/chatbot/chatbot.intent.types";
import type {
  ChatAction,
  ChatbotRequest,
  ChatMessage,
} from "@/features/main/components/chatbot/chatbot.types";
import { useVoiceConversation } from "@/features/main/components/chatbot/useVoiceConversation";
import {
  resolveWeatherLocation,
  searchWeatherLocations,
} from "@/features/weather/service";
import type { WeatherLocation } from "@/features/weather/types";
import { cn } from "@/lib/utils";
import type { InfoModalPayload } from "@/store/ui-store";
import { useUiStore } from "@/store/ui-store";

const AI_INTENT_CONFIDENCE_THRESHOLD = 0.6;

type ChatLlmContext = {
  previousIntent: IntentType | null;
  previousWeatherLocationName: string | null;
};

const VOICE_WAKE_PHRASES = [
  "하이보니",
  "하이버니",
  "아이보니",
  "아이버니",
  "헬로우보니",
  "헬로보니",
  "헬로우버니",
  "헬로버니",
  "헤이보니",
  "헤이버니",
  "해이보니",
  "해이버니",
  "하이보닝",
  "아이보닝",
];
const VOICE_CLOSE_PHRASES = [
  "굿바이보니",
  "굿바이버니",
  "바이보니",
  "바이버니",
  "아이보리",
  "바보",
];

function createChatbotTraceId() {
  return `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function logChatbotTiming(
  traceId: string,
  stage: string,
  details?: Record<string, string | number | boolean | null | undefined>,
) {
  const formattedDetails = details
    ? Object.entries(details)
        .map(([key, value]) => `${key}=${String(value)}`)
        .join(" ")
    : "";
  console.info(
    `[chatbot][frontend][${traceId}] ${stage}${formattedDetails ? ` ${formattedDetails}` : ""}`,
  );
}

function toChatIntentFromLlmAction(action: LlmIntentAction): ChatIntent {
  const rawInput = action.raw_segment.trim();

  if (action.intent === "PERSONAL_ISSUE") {
    return {
      type: "PERSONAL_ISSUE",
      rawInput,
    };
  }

  if (action.intent === "GREETING") {
    return {
      type: "GREETING",
      rawInput,
    };
  }

  if (action.intent === "WORLD_TOP_ISSUE") {
    return {
      type: "WORLD_TOP_ISSUE",
      rawInput,
    };
  }

  if (action.intent === "WEATHER") {
    const locationName = action.params.location_name?.trim() || null;
    return {
      type: "WEATHER",
      rawInput,
      locationName,
      needsLocation: locationName === null,
    };
  }

  return {
    type: "UNKNOWN",
    rawInput,
  };
}

function formatWeatherLocationLabel(location: WeatherLocation) {
  const name = location.name ?? "현재 위치";
  if (!location.country) {
    return name;
  }
  return `${name}, ${location.country}`;
}

function buildWeatherModalPayload(
  location: WeatherLocation,
  query?: string | null,
): InfoModalPayload {
  return {
    weatherLocationName: query ?? null,
    weatherResolvedLocation: location,
    weatherHideSearch: true,
  };
}

function buildWeatherClarifyActions(
  rawInput: string,
  locations: WeatherLocation[],
): ChatAction[] {
  const suffixMatch = rawInput.match(/(날씨|기온|온도|비|눈).*$/);
  const suffix = suffixMatch?.[0] ?? "날씨 알려줘";

  return locations.slice(0, 4).map((location) => ({
    kind: "follow-up-intent",
    label: formatWeatherLocationLabel(location),
    inputText: `${formatWeatherLocationLabel(location)} ${suffix}`.trim(),
  }));
}

function isCurrentLocationReference(value: string | null | undefined) {
  const normalized = value?.trim().replace(/\s+/g, "") ?? "";
  return (
    normalized === "여기" ||
    normalized === "여긴" ||
    normalized === "여기도" ||
    normalized === "여기요" ||
    normalized === "현재위치" ||
    normalized === "지금여기" ||
    normalized === "이곳" ||
    normalized === "이쪽"
  );
}

function shouldUseLocalFastPath(intent: ChatIntent) {
  if (intent.type === "GREETING") {
    return true;
  }

  if (intent.type === "CLOSE_MODAL") {
    return true;
  }

  if (intent.type === "COUNTRY_ISSUE_DETAIL") {
    return intent.referenceType !== "none";
  }

  if (intent.type === "WEATHER") {
    return !intent.needsLocation;
  }

  return false;
}

function isIssueOverrideNeeded(rawInput: string, intent: ChatIntent) {
  return (
    intent.type === "WEATHER" &&
    /(이슈|목록|브리핑|현황|소식|뉴스|토픽|issue|정보)/i.test(rawInput)
  );
}

function normalizeVoiceCommand(input: string) {
  return input.replace(/\s+/g, "").replace(/[?!.,~]/g, "").trim();
}

function getEditDistance(left: string, right: string) {
  const rowCount = left.length + 1;
  const columnCount = right.length + 1;
  const matrix = Array.from({ length: rowCount }, () =>
    Array<number>(columnCount).fill(0),
  );

  for (let row = 0; row < rowCount; row += 1) {
    matrix[row][0] = row;
  }

  for (let column = 0; column < columnCount; column += 1) {
    matrix[0][column] = column;
  }

  for (let row = 1; row < rowCount; row += 1) {
    for (let column = 1; column < columnCount; column += 1) {
      const substitutionCost = left[row - 1] === right[column - 1] ? 0 : 1;
      matrix[row][column] = Math.min(
        matrix[row - 1][column] + 1,
        matrix[row][column - 1] + 1,
        matrix[row - 1][column - 1] + substitutionCost,
      );
    }
  }

  return matrix[left.length][right.length];
}

function matchesVoicePhrase(
  normalizedInput: string,
  phrases: string[],
  maxDistance: number,
) {
  if (!normalizedInput) {
    return false;
  }

  if (phrases.some((phrase) => normalizedInput.includes(phrase))) {
    return true;
  }

  return phrases.some((phrase) => {
    if (Math.abs(normalizedInput.length - phrase.length) > maxDistance) {
      return false;
    }

    return getEditDistance(normalizedInput, phrase) <= maxDistance;
  });
}

function matchesExactVoicePhrase(normalizedInput: string, phrases: string[]) {
  if (!normalizedInput) {
    return false;
  }

  return phrases.some((phrase) => normalizedInput.includes(phrase));
}

function playVoiceModeSound(src: string, volume = 0.8) {
  if (typeof window === "undefined") {
    return;
  }

  const audio = new Audio(src);
  audio.volume = volume;
  void audio.play().catch(() => {
    // Ignore playback failures caused by browser autoplay restrictions.
  });
}

export function MainChatbotPanel() {
  const activeModal = useUiStore((state) => state.activeModal);
  const closeModal = useUiStore((state) => state.closeModal);
  const infoModal = useUiStore((state) => state.infoModal);
  const voiceModeEnabled = useUiStore((state) => state.voiceModeEnabled);
  const setVoiceModeEnabled = useUiStore((state) => state.setVoiceModeEnabled);
  const closeInfoModal = useUiStore((state) => state.closeInfoModal);
  const rightPanel = useUiStore((state) => state.rightPanel);
  const closeRightPanel = useUiStore((state) => state.closeRightPanel);
  const openInfoModal = useUiStore((state) => state.openInfoModal);
  const requestCountryFocus = useUiStore((state) => state.requestCountryFocus);
  const requestIssueFocus = useUiStore((state) => state.requestIssueFocus);
  const mapViewContext = useUiStore((state) => state.mapViewContext);
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeCountryId, setActiveCountryId] = useState<string | null>(null);
  const [chatLlmContext, setChatLlmContext] = useState<ChatLlmContext>({
    previousIntent: null,
    previousWeatherLocationName: null,
  });
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const handledVoiceTranscriptVersionRef = useRef(0);
  const {
    completeVoiceTurn,
    enterVoiceMode,
    enterStandbyMode,
    errorMessage: voiceErrorMessage,
    exitVoiceMode,
    interimTranscript,
    isStandbyMode,
    isVoiceMode,
    resumeActiveMode,
    status: voiceStatus,
    transcript: voiceTranscript,
    transcriptVersion: voiceTranscriptVersion,
  } = useVoiceConversation();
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
      previousIntentType: chatLlmContext.previousIntent,
      previousWeatherLocationName: chatLlmContext.previousWeatherLocationName,
      countryCatalog,
      countryCatalogById,
    });

  const rememberIntentContext = (intent: ChatIntent) => {
    if (
      intent.type !== "WEATHER" &&
      intent.type !== "PERSONAL_ISSUE" &&
      intent.type !== "WORLD_TOP_ISSUE"
    ) {
      return;
    }

    setChatLlmContext((current) => ({
      previousIntent: intent.type,
      previousWeatherLocationName:
        intent.type === "WEATHER"
          ? (intent.locationName ?? current.previousWeatherLocationName)
          : current.previousWeatherLocationName,
    }));
  };

  const detectIntentWithAi = async (rawInput: string, traceId: string) => {
    const startedAt = performance.now();
    try {
      const response = await parseChatIntentWithAi({
        message: rawInput,
        context: {
          previous_intent: chatLlmContext.previousIntent,
          previous_weather_location_name:
            chatLlmContext.previousWeatherLocationName,
          active_country_id: activeCountryId,
        },
      }, traceId);
      logChatbotTiming(traceId, "ai_intent_parse_done", {
        elapsed_ms: (performance.now() - startedAt).toFixed(1),
        confidence: response.confidence,
        fallback_recommended: response.fallback_recommended,
        actions: response.actions.length,
      });

      if (
        response.fallback_recommended ||
        response.confidence < AI_INTENT_CONFIDENCE_THRESHOLD ||
        response.actions.length === 0
      ) {
        logChatbotTiming(traceId, "ai_intent_parse_fallback");
        return null;
      }

      const intents = response.actions.map(toChatIntentFromLlmAction);
      if (intents.every((intent) => intent.type === "UNKNOWN")) {
        return null;
      }

      return intents;
    } catch {
      logChatbotTiming(traceId, "ai_intent_parse_failed", {
        elapsed_ms: (performance.now() - startedAt).toFixed(1),
      });
      return null;
    }
  };

  const runIntent = (
    intent: ChatIntent,
    traceId: string,
  ): Promise<{
    botReply: Pick<ChatMessage, "text" | "actions">;
    handled: boolean;
  }> => {
    if (intent.type === "WEATHER" && !intent.needsLocation) {
      return handleWeatherIntent(intent, traceId);
    }

    return Promise.resolve(runNonWeatherIntent(intent));
  };

  const runNonWeatherIntent = (
    intent: ChatIntent,
  ): {
    botReply: Pick<ChatMessage, "text" | "actions">;
    handled: boolean;
  } => {
    const infoModalRequest = resolveChatbotInfoModalRequest(intent);
    let botReply: Pick<ChatMessage, "text" | "actions">;
    let handled = false;
    const shouldCloseWeatherModal =
      infoModal.open &&
      infoModal.type === "weather" &&
      (intent.type === "COUNTRY_ISSUE_DETAIL" ||
        intent.type === "COUNTRY_ISSUE_LIST");

    if (shouldCloseWeatherModal) {
      closeInfoModal();
    }

    if (intent.type === "CLOSE_MODAL") {
      const hasInfoModalOpen = infoModal.open;
      const hasActiveModalOpen = activeModal !== "none";
      const hasRightPanelOpen =
        rightPanel.open ||
        rightPanel.issueId !== null ||
        rightPanel.subIssueId !== null;

      if (hasInfoModalOpen) {
        closeInfoModal();
      }

      if (hasActiveModalOpen) {
        closeModal();
      }

      if (hasRightPanelOpen) {
        closeRightPanel();
      }

      botReply =
        hasInfoModalOpen || hasActiveModalOpen || hasRightPanelOpen
          ? {
              text: "열려 있던 창을 닫았어요.",
            }
          : {
              text: "지금 닫을 수 있는 창이 열려 있지 않아요.",
            };
      handled = hasInfoModalOpen || hasActiveModalOpen || hasRightPanelOpen;
    } else if (intent.type === "COUNTRY_ISSUE_DETAIL") {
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
        intent.type === "GREETING" ||
        intent.type === "PERSONAL_ISSUE" ||
        intent.type === "WORLD_TOP_ISSUE" ||
        (intent.type === "WEATHER" && !intent.needsLocation);
    }

    if (infoModalRequest) {
      openInfoModal(infoModalRequest.type, infoModalRequest.payload);
    }

    rememberIntentContext(intent);

    return {
      botReply,
      handled,
    };
  };

  const handleWeatherIntent = async (
    intent: Extract<ChatIntent, { type: "WEATHER" }>,
    traceId: string,
  ): Promise<{
    botReply: Pick<ChatMessage, "text" | "actions">;
    handled: boolean;
  }> => {
    const locationQuery = intent.locationName?.trim() || "";
    if (!locationQuery) {
      return {
        botReply: buildModalReply(intent),
        handled: false,
      };
    }

    if (isCurrentLocationReference(locationQuery)) {
      const mapLocation = resolveMapWeatherLocation();
      if (!mapLocation) {
        return {
          handled: false,
          botReply: {
            text: "지금 지도에서 보고 있는 장소 기준으로 날씨를 보여드리려면 먼저 장소를 검색하거나 지도를 원하는 위치로 이동해 주세요.",
          },
        };
      }

      const payload = buildWeatherModalPayload(mapLocation);
      openInfoModal("weather", payload);
      rememberIntentContext({
        ...intent,
        locationName: mapLocation.name ?? "지도 위치",
        needsLocation: false,
      });

      return {
        handled: true,
        botReply: {
          text: `${formatWeatherLocationLabel(mapLocation)} 기준으로 오늘 날씨를 바로 열었어요.`,
          actions: [
            {
              kind: "info-modal",
              label: "같은 위치 날씨 다시 열기",
              infoModalType: "weather",
              infoModalPayload: payload,
            },
          ],
        },
      };
    }

    try {
      const resolveStartedAt = performance.now();
      const resolvedResponse = await resolveWeatherLocation(locationQuery);
      logChatbotTiming(traceId, "weather_resolve_done", {
        query: locationQuery,
        elapsed_ms: (performance.now() - resolveStartedAt).toFixed(1),
        success: resolvedResponse.success,
        has_data: Boolean(resolvedResponse.data),
      });
      if (resolvedResponse.success && resolvedResponse.data) {
        const payload = buildWeatherModalPayload(
          resolvedResponse.data,
          locationQuery,
        );
        openInfoModal("weather", payload);
        rememberIntentContext(intent);

        return {
          handled: true,
          botReply: {
            text: `${formatWeatherLocationLabel(resolvedResponse.data)} 기준으로 오늘 날씨를 바로 열었어요.`,
            actions: [
              {
                kind: "info-modal",
                label: "같은 지역 날씨 다시 열기",
                infoModalType: "weather",
                infoModalPayload: payload,
              },
            ],
          },
        };
      }

      const searchStartedAt = performance.now();
      const searchResponse = await searchWeatherLocations(locationQuery);
      logChatbotTiming(traceId, "weather_search_done", {
        query: locationQuery,
        elapsed_ms: (performance.now() - searchStartedAt).toFixed(1),
        success: searchResponse.success,
        result_count: searchResponse.data?.length ?? 0,
      });
      if (!searchResponse.success) {
        return {
          handled: false,
          botReply: {
            text: `${locationQuery} 날씨 요청으로 이해했어요. 지역을 바로 특정하지 못해서 조금 더 구체적으로 알려주시면 이어서 도와드릴게요.`,
          },
        };
      }

      const locations = searchResponse.data ?? [];
      if (locations.length === 1) {
        const payload = buildWeatherModalPayload(locations[0], locationQuery);
        openInfoModal("weather", payload);
        rememberIntentContext(intent);

        return {
          handled: true,
          botReply: {
            text: `${formatWeatherLocationLabel(locations[0])} 기준으로 오늘 날씨를 바로 열었어요.`,
            actions: [
              {
                kind: "info-modal",
                label: "같은 지역 날씨 다시 열기",
                infoModalType: "weather",
                infoModalPayload: payload,
              },
            ],
          },
        };
      }

      if (locations.length > 1) {
        return {
          handled: false,
          botReply: {
            text: `${locationQuery} 검색 결과가 여러 개예요. 어느 지역을 말씀하신 건지 한 번만 더 골라 주세요.`,
            actions: buildWeatherClarifyActions(intent.rawInput, locations),
          },
        };
      }

      return {
        handled: false,
        botReply: {
          text: `${locationQuery}에 해당하는 지역을 찾지 못했어요. 조금 더 구체적인 지명으로 다시 말씀해 주세요.`,
        },
      };
    } catch {
      logChatbotTiming(traceId, "weather_intent_failed", {
        query: locationQuery,
      });
      return {
        handled: false,
        botReply: {
          text: `${locationQuery} 날씨 요청을 처리하는 중 문제가 생겼어요. 지역명을 조금 더 구체적으로 다시 말씀해 주세요.`,
        },
      };
    }
  };

  const resolveMapWeatherLocation = () => {
    if (mapViewContext.selectedPlace) {
      const location: WeatherLocation = {
        name: mapViewContext.selectedPlace.name,
        country: null,
        latitude: mapViewContext.selectedPlace.lat,
        longitude: mapViewContext.selectedPlace.lng,
        timezone: null,
      };
      return location;
    }

    if (mapViewContext.center) {
      const location: WeatherLocation = {
        name: mapViewContext.countryName ?? "지도 위치",
        country: null,
        latitude: mapViewContext.center.lat,
        longitude: mapViewContext.center.lng,
        timezone: null,
      };
      return location;
    }

    return null;
  };

  const submitChatRequest = async ({ message, source }: ChatbotRequest) => {
    const trimmedInput = message.trim();

    if (!trimmedInput) {
      if (source === "VOICE") {
        completeVoiceTurn({
          errorMessage:
            "음성 인식 결과가 비어 있어 요청을 보내지 않았어요. 다시 한 번 말씀해 주세요.",
        });
      }
      return;
    }

    if (isSubmitting) {
      if (source === "VOICE") {
        completeVoiceTurn({
          errorMessage:
            "이전 음성 요청을 처리 중이에요. 잠시 후 다시 말씀해 주세요.",
        });
      }
      return;
    }

    setIsSubmitting(true);
    const userMessage = createMessage("user", trimmedInput, undefined, {
      source,
    });
    try {
      const traceId = createChatbotTraceId();
      const submitStartedAt = performance.now();
      logChatbotTiming(traceId, "submit_started", {
        raw_input: trimmedInput,
      });

      const splitInputs = splitChatInputIntoIntentTexts(trimmedInput);
      if (splitInputs.length === 1) {
        const fastPathIntent = detectIntent(trimmedInput);
        if (shouldUseLocalFastPath(fastPathIntent)) {
          logChatbotTiming(traceId, "local_fast_path_hit", {
            intent: fastPathIntent.type,
          });
          const result = await runIntent(fastPathIntent, traceId);
          const botMessage = createMessage(
            "bot",
            result.botReply.text,
            result.botReply.actions,
          );

          setMessages((current) => [...current, userMessage, botMessage]);
          if (source === "TEXT") {
            setInput("");
          }
          logChatbotTiming(traceId, "submit_completed", {
            elapsed_ms: (performance.now() - submitStartedAt).toFixed(1),
            mode: "local_fast_path",
          });
          return;
        }
      }

      const aiIntents = await detectIntentWithAi(trimmedInput, traceId);
      const normalizedAiIntents = aiIntents?.map((intent) =>
        isIssueOverrideNeeded(trimmedInput, intent)
          ? detectIntent(trimmedInput)
          : intent,
      );

      if (normalizedAiIntents && normalizedAiIntents.length >= 2) {
        const currentIntent = normalizedAiIntents[0];
        const pendingIntent = normalizedAiIntents[1];

        if (
          currentIntent.type !== "UNKNOWN" &&
          pendingIntent.type !== "UNKNOWN"
        ) {
          const currentResult = await runIntent(currentIntent, traceId);
          const multiReply = buildMultiIntentReply({
            currentIntent,
            pendingIntent,
            pendingInputText: pendingIntent.rawInput,
            currentReply: currentResult.botReply,
            currentHandled: currentResult.handled,
          });
          const botMessage = createMessage(
            "bot",
            multiReply.text,
            multiReply.actions,
          );

          setMessages((current) => [...current, userMessage, botMessage]);
          if (source === "TEXT") {
            setInput("");
          }
          logChatbotTiming(traceId, "submit_completed", {
            elapsed_ms: (performance.now() - submitStartedAt).toFixed(1),
            mode: "ai_multi_intent",
          });
          return;
        }
      }

      if (
        normalizedAiIntents &&
        normalizedAiIntents.length === 1 &&
        normalizedAiIntents[0].type !== "UNKNOWN"
      ) {
        const result = await runIntent(normalizedAiIntents[0], traceId);
        const botMessage = createMessage(
          "bot",
          result.botReply.text,
          result.botReply.actions,
        );

        setMessages((current) => [...current, userMessage, botMessage]);
        if (source === "TEXT") {
          setInput("");
        }
        logChatbotTiming(traceId, "submit_completed", {
          elapsed_ms: (performance.now() - submitStartedAt).toFixed(1),
          mode: "ai_single_intent",
        });
        return;
      }

      logChatbotTiming(traceId, "keyword_fallback_started");

      if (splitInputs.length >= 2) {
        const currentInput = splitInputs[0];
        const pendingInput = splitInputs[1];
        const currentIntent = detectIntent(currentInput);
        const pendingIntent = detectIntent(pendingInput);

        if (
          currentIntent.type !== "UNKNOWN" &&
          pendingIntent.type !== "UNKNOWN"
        ) {
          const currentResult = await runIntent(currentIntent, traceId);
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
          if (source === "TEXT") {
            setInput("");
          }
          logChatbotTiming(traceId, "submit_completed", {
            elapsed_ms: (performance.now() - submitStartedAt).toFixed(1),
            mode: "keyword_multi_intent",
          });
          return;
        }
      }

      const intent = detectIntent(trimmedInput);
      const result = await runIntent(intent, traceId);
      const botMessage = createMessage(
        "bot",
        result.botReply.text,
        result.botReply.actions,
      );

      setMessages((current) => [...current, userMessage, botMessage]);
      if (source === "TEXT") {
        setInput("");
      }
      logChatbotTiming(traceId, "submit_completed", {
        elapsed_ms: (performance.now() - submitStartedAt).toFixed(1),
        mode: "keyword_single_intent",
      });
    } finally {
      setIsSubmitting(false);
      if (source === "VOICE") {
        completeVoiceTurn();
      }
    }
  };

  const handleVoiceTranscriptReady = useEffectEvent((nextTranscript: string) => {
    const normalizedTranscript = normalizeVoiceCommand(nextTranscript);
    const isCloseCommand = matchesExactVoicePhrase(
      normalizedTranscript,
      VOICE_CLOSE_PHRASES,
    );
    const isWakeCommand = matchesVoicePhrase(
      normalizedTranscript,
      VOICE_WAKE_PHRASES,
      2,
    );

    console.info("[voice][wake-check]", {
      rawTranscript: nextTranscript,
      normalizedTranscript,
      isStandbyMode,
      isWakeCommand,
      isCloseCommand,
    });

    if (isStandbyMode) {
      if (isWakeCommand) {
        setIsOpen(true);
        resumeActiveMode();
        playVoiceModeSound("/sounds/voice-on.mp3", 0.75);
        console.info("[voice][wake-check] wake command matched from standby");
        return;
      }

      console.info("[voice][wake-check] standby mode ignored transcript");
      enterStandbyMode();
      return;
    }

    if (isCloseCommand) {
      playVoiceModeSound("/sounds/voice-off.mp3", 1);
      enterStandbyMode();
      console.info("[voice][wake-check] standby command matched");
      return;
    }

    if (isWakeCommand) {
      setIsOpen(true);
      completeVoiceTurn();
      console.info("[voice][wake-check] wake command ignored while already active");
      return;
    }

    console.info("[voice][wake-check] forwarding transcript to chatbot");
    void submitChatRequest({
      message: nextTranscript,
      source: "VOICE",
    });
  });

  useEffect(() => {
    let isCancelled = false;

    const syncVoiceMode = async () => {
      if (voiceModeEnabled) {
        if (isVoiceMode) {
          return;
        }

        const started = await enterVoiceMode({ startInStandby: true });
        if (!started && !isCancelled) {
          setVoiceModeEnabled(false);
        }
        return;
      }

      if (isVoiceMode) {
        exitVoiceMode();
      }
    };

    void syncVoiceMode();

    return () => {
      isCancelled = true;
    };
  }, [enterVoiceMode, exitVoiceMode, isVoiceMode, setVoiceModeEnabled, voiceModeEnabled]);

  useEffect(() => {
    if (
      !isVoiceMode ||
      !voiceTranscript ||
      voiceTranscriptVersion === handledVoiceTranscriptVersionRef.current
    ) {
      return;
    }

    handledVoiceTranscriptVersionRef.current = voiceTranscriptVersion;
    handleVoiceTranscriptReady(voiceTranscript);
  }, [handleVoiceTranscriptReady, isVoiceMode, voiceTranscript, voiceTranscriptVersion]);

  const handleSubmit = () => {
    void submitChatRequest({
      message: input,
      source: "TEXT",
    });
  };

  const handleEnterVoiceMode = async () => {
    setIsOpen(true);
    setVoiceModeEnabled(true);
  };

  const handleClosePanel = () => {
    setIsOpen(false);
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
            ? `${weatherLocationName} 기준으로 ${INFO_MODAL_LABELS[action.infoModalType]}를 다시 열었어요.`
            : `${INFO_MODAL_LABELS[action.infoModalType]}를 다시 열었어요.`,
        ),
      ]);
      return;
    }

    if (action.kind === "follow-up-intent") {
      void submitChatRequest({
        message: action.inputText,
        source: "TEXT",
      });
      return;
    }

    requestIssueFocus({
      countryId: action.countryId,
      issueId: action.issueId,
    });
    if (infoModal.open && infoModal.type === "weather") {
      closeInfoModal();
    }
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
                <p className="text-sm font-semibold">지구본 도우미</p>
                <p className="text-xs text-white/65">
                  세계 이슈와 날씨를 빠르게 찾아드릴게요
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClosePanel}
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
          disabled={isSubmitting}
        />
      </section>

      {isVoiceMode ? (
        <VoiceConversationPanel
          errorMessage={voiceErrorMessage}
          interimTranscript={interimTranscript}
          isVoiceMode={isVoiceMode}
          onExit={exitVoiceMode}
          onStart={handleEnterVoiceMode}
          status={voiceStatus}
          transcript={voiceTranscript}
        />
      ) : null}
    </>
  );
}
