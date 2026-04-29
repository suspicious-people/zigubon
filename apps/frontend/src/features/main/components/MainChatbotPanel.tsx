"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { MessageCircleMore, Sparkles, X } from "lucide-react";
import { parseChatIntentWithAi } from "@/features/main/components/chatbot/chatbot.ai.api";
import type { LlmIntentAction } from "@/features/main/components/chatbot/chatbot.ai.types";
import { ChatbotComposer } from "@/features/main/components/chatbot/ChatbotComposer";
import { ChatbotMessageList } from "@/features/main/components/chatbot/ChatbotMessageList";
import { VoiceConversationPanel } from "@/features/main/components/chatbot/VoiceConversationPanel";
import {
  buildCountryIssueListSpeechText,
  buildWeatherLookupSpeechText,
} from "@/features/main/components/chatbot/chatbot.speech";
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
import { useChatbotSpeech } from "@/features/main/components/chatbot/useChatbotSpeech";
import { useVoiceConversation } from "@/features/main/components/chatbot/useVoiceConversation";
import {
  getWeatherSpeechSummary,
  resolveWeatherLocation,
  searchWeatherLocations,
} from "@/features/weather/service";
import type { WeatherLocation } from "@/features/weather/types";
import { cn } from "@/lib/utils";
import type { InfoModalPayload } from "@/store/ui-store";
import { useUiStore } from "@/store/ui-store";

const AI_INTENT_CONFIDENCE_THRESHOLD = 0.6;
const VOICE_TTS_START_DELAY_MS = 700;

type ChatLlmContext = {
  previousIntent: IntentType | null;
  previousWeatherLocationName: string | null;
};

type ChatbotReply = Pick<ChatMessage, "text" | "actions" | "speechText">;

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
  return location.name ?? location.country ?? "현재 위치";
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

  if (intent.type === "PERSONAL_ISSUE" || intent.type === "WORLD_TOP_ISSUE") {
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
  return input
    .replace(/\s+/g, "")
    .replace(/[?!.,~]/g, "")
    .trim();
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

function delay(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export function MainChatbotPanel() {
  const activeModal = useUiStore((state) => state.activeModal);
  const closeModal = useUiStore((state) => state.closeModal);
  const infoModal = useUiStore((state) => state.infoModal);
  const voiceModeEnabled = useUiStore((state) => state.voiceModeEnabled);
  const setVoiceModeEnabled = useUiStore((state) => state.setVoiceModeEnabled);
  const speechAnswerEnabled = useUiStore((state) => state.speechAnswerEnabled);
  const speechAnswerPreviewRequestId = useUiStore(
    (state) => state.speechAnswerPreviewRequestId,
  );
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
  const pendingBotMessageIdRef = useRef<string | null>(null);
  const handledVoiceTranscriptVersionRef = useRef(0);
  const handledSpeechPreviewRequestIdRef = useRef(0);
  const isSpeechPlaybackActiveRef = useRef(false);
  const {
    isSupported: isSpeechSupported,
    speak: speakChatbotReply,
    stop: stopChatbotSpeech,
  } = useChatbotSpeech(speechAnswerEnabled);
  const {
    completeVoiceTurn,
    enterVoiceMode,
    enterStandbyMode,
    errorMessage: voiceErrorMessage,
    exitVoiceMode,
    interimTranscript,
    isStandbyMode,
    isVoiceMode,
    pauseListeningForSpeech,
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
      const response = await parseChatIntentWithAi(
        {
          message: rawInput,
          context: {
            previous_intent: chatLlmContext.previousIntent,
            previous_weather_location_name:
              chatLlmContext.previousWeatherLocationName,
            active_country_id: activeCountryId,
          },
        },
        traceId,
      );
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
    botReply: ChatbotReply;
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
    botReply: ChatbotReply;
    handled: boolean;
  } => {
    const infoModalRequest = resolveChatbotInfoModalRequest(intent);
    let botReply: ChatbotReply;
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
              text: "열려 있던 창을 닫았습니다.",
              speechText: "열려 있던 창을 닫았습니다.",
            }
          : {
              text: "현재 닫을 수 있는 창이 없습니다.",
              speechText: "현재 닫을 수 있는 창이 없습니다.",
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
          speechText: buildCountryIssueListSpeechText(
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
    botReply: ChatbotReply;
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
            text: "현재 지도 위치의 날씨를 보려면 먼저 장소를 검색하거나 지도를 원하는 위치로 이동해 주세요.",
            speechText:
              "현재 지도 위치의 날씨를 보려면 먼저 장소를 검색하거나 지도를 이동해 주세요.",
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
        botReply: await buildWeatherReplyForLocation({
          location: mapLocation,
          payload,
          fallbackLabel: "같은 위치",
          traceId,
        }),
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
          botReply: await buildWeatherReplyForLocation({
            location: resolvedResponse.data,
            payload,
            fallbackLabel: "같은 지역",
            traceId,
          }),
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
            text: `${locationQuery}의 위치를 정확히 찾지 못했습니다. 도시명이나 국가명을 조금 더 구체적으로 입력해 주세요.`,
            speechText: `${locationQuery}의 위치를 정확히 찾지 못했습니다. 더 구체적인 지역명으로 다시 말씀해 주세요.`,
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
          botReply: await buildWeatherReplyForLocation({
            location: locations[0],
            payload,
            fallbackLabel: "같은 지역",
            traceId,
          }),
        };
      }

      if (locations.length > 1) {
        return {
          handled: false,
          botReply: {
            text: `${locationQuery}와 일치하는 지역이 여러 곳 있습니다. 확인하려는 지역을 선택해 주세요.`,
            speechText: `${locationQuery}와 일치하는 지역이 여러 곳 있습니다. 화면에서 지역을 선택해 주세요.`,
            actions: buildWeatherClarifyActions(intent.rawInput, locations),
          },
        };
      }

      return {
        handled: false,
        botReply: {
          text: `${locationQuery}에 해당하는 지역을 찾지 못했습니다. 도시명이나 국가명을 다시 확인해 주세요.`,
          speechText: `${locationQuery}에 해당하는 지역을 찾지 못했습니다. 더 구체적인 지명으로 다시 말씀해 주세요.`,
        },
      };
    } catch {
      logChatbotTiming(traceId, "weather_intent_failed", {
        query: locationQuery,
      });
      return {
        handled: false,
        botReply: {
          text: `${locationQuery} 날씨 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.`,
          speechText:
            "날씨 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
        },
      };
    }
  };

  const buildWeatherReplyForLocation = async ({
    fallbackLabel,
    location,
    payload,
    traceId,
  }: {
    fallbackLabel: string;
    location: WeatherLocation;
    payload: InfoModalPayload;
    traceId: string;
  }): Promise<ChatbotReply> => {
    const speechText = await resolveWeatherSpeechText(
      location,
      payload,
      traceId,
    );

    return {
      text: speechText,
      speechText,
      actions: [
        {
          kind: "info-modal",
          label: `${fallbackLabel} 다시 보기`,
          infoModalType: "weather",
          infoModalPayload: payload,
        },
      ],
    };
  };

  const resolveWeatherSpeechText = async (
    location: WeatherLocation,
    payload: InfoModalPayload,
    traceId: string,
  ) => {
    const fallbackSpeechText = buildWeatherLookupSpeechText(location);
    try {
      const startedAt = performance.now();
      const response = await getWeatherSpeechSummary(
        {
          latitude: location.latitude,
          longitude: location.longitude,
          searchQuery: payload.weatherLocationName ?? undefined,
          locationName: location.name ?? undefined,
          country: location.country ?? undefined,
          timezone: location.timezone ?? undefined,
        },
        traceId,
      );
      logChatbotTiming(traceId, "weather_speech_summary_done", {
        elapsed_ms: (performance.now() - startedAt).toFixed(1),
        success: response.success,
        has_data: Boolean(response.data?.speechText),
      });
      return response.success && response.data?.speechText
        ? response.data.speechText
        : fallbackSpeechText;
    } catch {
      logChatbotTiming(traceId, "weather_speech_summary_failed");
      return fallbackSpeechText;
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

  const createBotMessageFromReply = (reply: ChatbotReply) =>
    createMessage("bot", reply.text, reply.actions, {
      speechText: reply.speechText,
    });

  const createTypingMessage = () =>
    createMessage("bot", "", undefined, {
      status: "typing",
    });

  const appendChatTurn = async (
    userMessage: ChatMessage,
    botMessage: ChatMessage,
    options?: {
      delayBeforeSpeechMs?: number;
      waitForSpeech?: boolean;
    },
  ) => {
    const pendingBotMessageId = pendingBotMessageIdRef.current;

    setMessages((current) => {
      if (!pendingBotMessageId) {
        return [...current, userMessage, botMessage];
      }

      return current.map((message) =>
        message.id === pendingBotMessageId ? botMessage : message,
      );
    });
    pendingBotMessageIdRef.current = null;
    console.info("TTS가 읽어야 하는 문장:", botMessage.speechText ?? "(없음)");

    if (speechAnswerEnabled && !botMessage.speechText?.trim()) {
      console.warn(
        "[chatbot][tts] speechText가 비어 있어 음성 답변을 재생하지 않습니다.",
        {
          botMessageText: botMessage.text,
        },
      );
    }

    if (options?.delayBeforeSpeechMs) {
      await delay(options.delayBeforeSpeechMs);
    }

    isSpeechPlaybackActiveRef.current = true;
    const speech = speakChatbotReply(botMessage.speechText).finally(() => {
      isSpeechPlaybackActiveRef.current = false;
    });

    if (options?.waitForSpeech) {
      await speech;
      return;
    }

    void speech;
    return Promise.resolve();
  };

  const submitChatRequest = async ({ message, source }: ChatbotRequest) => {
    const trimmedInput = message.trim();

    if (!trimmedInput) {
      if (source === "VOICE") {
        completeVoiceTurn({
          errorMessage: "음성을 인식하지 못했습니다. 다시 한 번 말씀해 주세요.",
        });
      }
      return;
    }

    if (isSubmitting) {
      stopChatbotSpeech();
      if (source === "VOICE") {
        completeVoiceTurn({
          errorMessage:
            "이전 요청을 처리하고 있습니다. 잠시 후 다시 말씀해 주세요.",
        });
      }
      return;
    }

    stopChatbotSpeech();
    if (source === "VOICE") {
      await pauseListeningForSpeech();
    }
    setIsSubmitting(true);
    const userMessage = createMessage("user", trimmedInput, undefined, {
      source,
    });
    const typingMessage = createTypingMessage();
    pendingBotMessageIdRef.current = typingMessage.id;
    setMessages((current) => [...current, userMessage, typingMessage]);
    if (source === "TEXT") {
      setInput("");
    }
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
          const botMessage = createBotMessageFromReply(result.botReply);

          await appendChatTurn(userMessage, botMessage, {
            delayBeforeSpeechMs:
              source === "VOICE" ? VOICE_TTS_START_DELAY_MS : undefined,
            waitForSpeech: source === "VOICE",
          });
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
          const botMessage = createBotMessageFromReply(multiReply);

          await appendChatTurn(userMessage, botMessage, {
            delayBeforeSpeechMs:
              source === "VOICE" ? VOICE_TTS_START_DELAY_MS : undefined,
            waitForSpeech: source === "VOICE",
          });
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
        const botMessage = createBotMessageFromReply(result.botReply);

        await appendChatTurn(userMessage, botMessage, {
          delayBeforeSpeechMs:
            source === "VOICE" ? VOICE_TTS_START_DELAY_MS : undefined,
          waitForSpeech: source === "VOICE",
        });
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
          const botMessage = createBotMessageFromReply(multiReply);

          await appendChatTurn(userMessage, botMessage, {
            delayBeforeSpeechMs:
              source === "VOICE" ? VOICE_TTS_START_DELAY_MS : undefined,
            waitForSpeech: source === "VOICE",
          });
          logChatbotTiming(traceId, "submit_completed", {
            elapsed_ms: (performance.now() - submitStartedAt).toFixed(1),
            mode: "keyword_multi_intent",
          });
          return;
        }
      }

      const intent = detectIntent(trimmedInput);
      const result = await runIntent(intent, traceId);
      const botMessage = createBotMessageFromReply(result.botReply);

      await appendChatTurn(userMessage, botMessage, {
        delayBeforeSpeechMs:
          source === "VOICE" ? VOICE_TTS_START_DELAY_MS : undefined,
        waitForSpeech: source === "VOICE",
      });
      logChatbotTiming(traceId, "submit_completed", {
        elapsed_ms: (performance.now() - submitStartedAt).toFixed(1),
        mode: "keyword_single_intent",
      });
    } catch {
      const botMessage = createMessage(
        "bot",
        "일시적인 오류로 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.",
        undefined,
        {
          speechText:
            "일시적인 오류로 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.",
        },
      );
      await appendChatTurn(userMessage, botMessage, {
        delayBeforeSpeechMs:
          source === "VOICE" ? VOICE_TTS_START_DELAY_MS : undefined,
        waitForSpeech: source === "VOICE",
      });
    } finally {
      pendingBotMessageIdRef.current = null;
      setIsSubmitting(false);
      if (source === "VOICE") {
        completeVoiceTurn();
      }
    }
  };

  const handleVoiceTranscriptReady = useEffectEvent(
    (nextTranscript: string) => {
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
        console.info(
          "[voice][wake-check] wake command ignored while already active",
        );
        return;
      }

      console.info("[voice][wake-check] forwarding transcript to chatbot");
      void submitChatRequest({
        message: nextTranscript,
        source: "VOICE",
      });
    },
  );

  useEffect(() => {
    let isCancelled = false;

    const syncVoiceMode = async () => {
      if (voiceModeEnabled) {
        if (isVoiceMode) {
          return;
        }

        stopChatbotSpeech();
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
  }, [
    enterVoiceMode,
    exitVoiceMode,
    isVoiceMode,
    setVoiceModeEnabled,
    stopChatbotSpeech,
    voiceModeEnabled,
  ]);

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
  }, [
    handleVoiceTranscriptReady,
    isVoiceMode,
    voiceTranscript,
    voiceTranscriptVersion,
  ]);

  useEffect(() => {
    if (voiceStatus === "LISTENING") {
      if (isSpeechPlaybackActiveRef.current) {
        void pauseListeningForSpeech();
        return;
      }

      stopChatbotSpeech();
    }
  }, [pauseListeningForSpeech, stopChatbotSpeech, voiceStatus]);

  useEffect(() => {
    if (
      !speechAnswerEnabled ||
      speechAnswerPreviewRequestId === 0 ||
      speechAnswerPreviewRequestId === handledSpeechPreviewRequestIdRef.current
    ) {
      return;
    }

    handledSpeechPreviewRequestIdRef.current = speechAnswerPreviewRequestId;
    let isCancelled = false;

    const playSpeechAnswerPreview = async () => {
      if (isVoiceMode) {
        await pauseListeningForSpeech();
        await delay(VOICE_TTS_START_DELAY_MS);
      }

      if (isCancelled) {
        return;
      }

      isSpeechPlaybackActiveRef.current = true;
      await speakChatbotReply("음성 답변이 켜졌습니다.").finally(() => {
        isSpeechPlaybackActiveRef.current = false;
      });

      if (!isCancelled && isVoiceMode) {
        completeVoiceTurn();
      }
    };

    void playSpeechAnswerPreview();

    return () => {
      isCancelled = true;
    };
  }, [
    completeVoiceTurn,
    isVoiceMode,
    pauseListeningForSpeech,
    speakChatbotReply,
    speechAnswerEnabled,
    speechAnswerPreviewRequestId,
  ]);

  const handleSubmit = () => {
    void submitChatRequest({
      message: input,
      source: "TEXT",
    });
  };

  const handleEnterVoiceMode = async () => {
    stopChatbotSpeech();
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
      const text = weatherLocationName
        ? `${weatherLocationName} 기준 ${INFO_MODAL_LABELS[action.infoModalType]}를 다시 표시했습니다.`
        : `${INFO_MODAL_LABELS[action.infoModalType]}를 다시 표시했습니다.`;
      const botMessage = createMessage("bot", text, undefined, {
        speechText: text,
      });
      setMessages((current) => [...current, botMessage]);
      console.info(
        "TTS가 읽어야 하는 문장:",
        botMessage.speechText ?? "(없음)",
      );
      speakChatbotReply(botMessage.speechText);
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
    const text = `${action.countryName}의 "${action.issueTitle}" 이슈를 열었습니다. 오른쪽 패널에서 상세 내용을 확인할 수 있어요.`;
    const speechText = `${action.countryName}의 ${action.issueTitle} 이슈를 열었습니다.`;
    const botMessage = createMessage("bot", text, undefined, {
      speechText,
    });
    setMessages((current) => [...current, botMessage]);
    console.info("TTS가 읽어야 하는 문장:", botMessage.speechText ?? "(없음)");
    speakChatbotReply(botMessage.speechText);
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
        <span>{isOpen ? "도우미 닫기" : "도우미 열기"}</span>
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
                <p className="text-sm font-semibold">글로벌 이슈 도우미</p>
                <p className="text-xs text-white/65">
                  {speechAnswerEnabled && !isSpeechSupported
                    ? "현재 브라우저는 음성 답변을 지원하지 않습니다"
                    : "이슈와 날씨를 빠르게 안내해드려요"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClosePanel}
              className="rounded-full border border-white/10 bg-white/5 p-2 text-white/75 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="도우미 닫기"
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
