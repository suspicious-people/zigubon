"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { parseChatIntentWithAi } from "@/features/main/components/chatbot/chatbot.ai.api";
import {
  isIssueOverrideNeeded,
  toChatIntentFromLlmAction,
  toLlmChatbotContext,
} from "@/features/main/components/chatbot/chatbot.ai.mapper";
import { ChatbotComposer } from "@/features/main/components/chatbot/ChatbotComposer";
import { ChatbotMessageList } from "@/features/main/components/chatbot/ChatbotMessageList";
import { VoiceConversationPanel } from "@/features/main/components/chatbot/VoiceConversationPanel";
import {
  buildMultiIntentReply,
  createMessage,
  INFO_MODAL_LABELS,
  INITIAL_MESSAGES,
} from "@/features/main/components/chatbot/chatbot.logic";
import {
  buildCountryCatalog,
  keywordIntentDetector,
} from "@/features/main/components/chatbot/chatbot.intent";
import {
  buildChatbotContext,
  type ChatbotContext,
  type ChatbotExecutedActionContext,
  type ChatbotRecentWeatherContext,
} from "@/features/main/components/chatbot/chatbot.context";
import {
  buildConfirmationCancelledReply,
  buildConfirmationReminderReply,
  buildNoPendingConfirmationReply,
  parseConfirmationDecision,
  type PendingChatbotConfirmation,
} from "@/features/main/components/chatbot/chatbot.confirmation";
import { routeChatInputDeterministically } from "@/features/main/components/chatbot/chatbot.router";
import type {
  ChatIntent,
  IntentType,
} from "@/features/main/components/chatbot/chatbot.intent.types";
import type {
  ChatAction,
  ChatbotReply,
  ChatbotRequest,
  ChatMessage,
} from "@/features/main/components/chatbot/chatbot.types";
import {
  buildWeatherModalPayload,
  formatWeatherLocationLabel,
} from "@/features/main/components/chatbot/chatbot.weather-ui";
import { useChatbotSpeech } from "@/features/main/components/chatbot/useChatbotSpeech";
import { useChatbotIntentRunner } from "@/features/main/components/chatbot/useChatbotIntentRunner";
import { useVoiceConversation } from "@/features/main/components/chatbot/useVoiceConversation";
import {
  isVoiceCloseCommand,
  isVoiceWakeCommand,
  normalizeVoiceCommand,
  playVoiceModeSound,
} from "@/features/main/components/chatbot/chatbot.voice-command";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth-store";
import { useUiStore } from "@/store/ui-store";

const AI_INTENT_CONFIDENCE_THRESHOLD = 0.6;
const VOICE_TTS_START_DELAY_MS = 700;
const WEATHER_HISTORY_LIMIT = 10;

type ChatLlmContext = {
  previousIntent: IntentType | null;
  previousWeatherLocationName: string | null;
};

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

function delay(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export function MainChatbotPanel() {
  const isLoggedIn = useAuthStore((state) => state.isLoggedIn);
  const logout = useAuthStore((state) => state.logout);
  const activeModal = useUiStore((state) => state.activeModal);
  const closeModal = useUiStore((state) => state.closeModal);
  const infoModal = useUiStore((state) => state.infoModal);
  const voiceModeEnabled = useUiStore((state) => state.voiceModeEnabled);
  const setVoiceModeEnabled = useUiStore((state) => state.setVoiceModeEnabled);
  const speechAnswerEnabled = useUiStore((state) => state.speechAnswerEnabled);
  const speechAnswerPreviewRequestId = useUiStore(
    (state) => state.speechAnswerPreviewRequestId,
  );
  const isOpen = useUiStore((state) => state.chatbotPanelOpen);
  const setChatbotPanelOpen = useUiStore((state) => state.setChatbotPanelOpen);
  const closeInfoModal = useUiStore((state) => state.closeInfoModal);
  const rightPanel = useUiStore((state) => state.rightPanel);
  const closeRightPanel = useUiStore((state) => state.closeRightPanel);
  const openInfoModal = useUiStore((state) => state.openInfoModal);
  const requestCountryFocus = useUiStore((state) => state.requestCountryFocus);
  const requestIssueFocus = useUiStore((state) => state.requestIssueFocus);
  const requestSubIssueFocus = useUiStore(
    (state) => state.requestSubIssueFocus,
  );
  const requestMapLocationFocus = useUiStore(
    (state) => state.requestMapLocationFocus,
  );
  const requestMapDisplayMode = useUiStore(
    (state) => state.requestMapDisplayMode,
  );
  const mapViewContext = useUiStore((state) => state.mapViewContext);
  const selectedDateIso = useUiStore((state) => state.selectedDateIso);
  const selectedDateTimeIso = useUiStore((state) => state.selectedDateTimeIso);
  const [input, setInput] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeCountryId, setActiveCountryId] = useState<string | null>(null);
  const [chatLlmContext, setChatLlmContext] = useState<ChatLlmContext>({
    previousIntent: null,
    previousWeatherLocationName: null,
  });
  const [lastExecutedAction, setLastExecutedAction] =
    useState<ChatbotExecutedActionContext | null>(null);
  const [lastWeather, setLastWeather] =
    useState<ChatbotRecentWeatherContext | null>(null);
  const [recentWeatherHistory, setRecentWeatherHistory] = useState<
    ChatbotRecentWeatherContext[]
  >([]);
  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingChatbotConfirmation | null>(null);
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

  const createChatbotContextSnapshot = () =>
    buildChatbotContext({
      activeCountryId,
      activeModal,
      chatbotPanelOpen: isOpen,
      countryCatalog,
      infoModal,
      lastExecutedAction,
      lastWeather,
      rightPanel,
      selectedDateIso,
      selectedDateTimeIso,
    });

  const rememberExecutedAction = (
    actionId: string,
    params?: Record<string, unknown>,
  ) => {
    setLastExecutedAction({
      actionId,
      params,
      executedAt: new Date().toISOString(),
    });
  };

  const rememberWeatherContext = (context: ChatbotRecentWeatherContext) => {
    setLastWeather(context);
    setRecentWeatherHistory((current) =>
      [...current, context].slice(-WEATHER_HISTORY_LIMIT),
    );
  };

  useEffect(() => {
    if (!isOpen || !messageListRef.current) {
      return;
    }

    messageListRef.current.scrollTo({
      top: messageListRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [isOpen, messages]);

  const detectIntent = (
    rawInput: string,
    context: ChatbotContext = createChatbotContextSnapshot(),
  ) =>
    keywordIntentDetector.detect(rawInput, {
      activeCountryId: context.selectedCountry?.countryId ?? activeCountryId,
      context,
      previousIntentType: chatLlmContext.previousIntent,
      previousWeatherLocationName: chatLlmContext.previousWeatherLocationName,
      countryCatalog,
      countryCatalogById,
    });

  const rememberIntentContext = (intent: ChatIntent) => {
    if (
      intent.type !== "WEATHER" &&
      intent.type !== "WEATHER_QA" &&
      intent.type !== "GENERAL_QA" &&
      intent.type !== "ISSUE_QA" &&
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

  const { runIntent } = useChatbotIntentRunner({
    activeModal,
    closeInfoModal,
    closeModal,
    closeRightPanel,
    countryCatalogById,
    infoModal,
    isLoggedIn,
    lastWeather,
    logChatbotTiming,
    logout,
    mapViewContext,
    openInfoModal,
    recentWeatherHistory,
    rememberExecutedAction,
    rememberWeatherContext,
    rememberIntentContext,
    requestMapDisplayMode,
    requestCountryFocus,
    requestIssueFocus,
    requestMapLocationFocus,
    requestSubIssueFocus,
    rightPanel,
    setActiveCountryId,
    setPendingConfirmation,
    setVoiceModeEnabled,
    voiceModeEnabled,
  });

  const detectIntentWithAi = async (
    rawInput: string,
    traceId: string,
    context: ChatbotContext,
  ) => {
    const startedAt = performance.now();
    try {
      const response = await parseChatIntentWithAi(
        {
          message: rawInput,
          context: {
            previous_intent: chatLlmContext.previousIntent,
            previous_weather_location_name:
              chatLlmContext.previousWeatherLocationName,
            active_country_id:
              context.selectedCountry?.countryId ?? activeCountryId,
            ...toLlmChatbotContext(context),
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

      const intents = response.actions.map((action) =>
        toChatIntentFromLlmAction(action, {
          context,
          countryCatalogById,
        }),
      );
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
      resetMessagesBeforeAppend?: boolean;
      waitForSpeech?: boolean;
    },
  ) => {
    const pendingBotMessageId = pendingBotMessageIdRef.current;

    setMessages((current) => {
      if (options?.resetMessagesBeforeAppend) {
        return [...INITIAL_MESSAGES, userMessage, botMessage];
      }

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

      const appendBotReply = async (
        reply: ChatbotReply,
        mode: string,
        options?: {
          resetMessagesBeforeAppend?: boolean;
        },
      ) => {
        const botMessage = createBotMessageFromReply(reply);
        await appendChatTurn(userMessage, botMessage, {
          delayBeforeSpeechMs:
            source === "VOICE" ? VOICE_TTS_START_DELAY_MS : undefined,
          resetMessagesBeforeAppend: options?.resetMessagesBeforeAppend,
          waitForSpeech: source === "VOICE",
        });
        logChatbotTiming(traceId, "submit_completed", {
          elapsed_ms: (performance.now() - submitStartedAt).toFixed(1),
          mode,
        });
      };

      const appendIntentResult = async (
        intent: ChatIntent,
        mode: string,
        options?: {
          skipConfirmation?: boolean;
        },
      ) => {
        const result = await runIntent(intent, traceId, options);

        await appendBotReply(result.botReply, mode, {
          resetMessagesBeforeAppend: result.resetMessagesBeforeAppend,
        });
      };
      const appendMultiIntentResult = async (
        currentIntent: ChatIntent,
        pendingIntent: ChatIntent,
        pendingInputText: string,
        mode: string,
      ) => {
        const currentResult = await runIntent(currentIntent, traceId);
        const multiReply = buildMultiIntentReply({
          currentIntent,
          pendingIntent,
          pendingInputText,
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
          mode,
        });
      };

      const confirmationDecision = parseConfirmationDecision(trimmedInput);

      if (pendingConfirmation) {
        if (confirmationDecision === "confirm") {
          const confirmationToRun = pendingConfirmation;
          setPendingConfirmation(null);
          await appendIntentResult(
            confirmationToRun.intent,
            "confirmation_confirmed",
            {
              skipConfirmation: true,
            },
          );
          return;
        }

        if (confirmationDecision === "cancel") {
          const confirmationToCancel = pendingConfirmation;
          setPendingConfirmation(null);
          await appendBotReply(
            buildConfirmationCancelledReply(confirmationToCancel),
            "confirmation_cancelled",
          );
          return;
        }

        await appendBotReply(
          buildConfirmationReminderReply(pendingConfirmation),
          "confirmation_reminder",
        );
        return;
      }

      if (confirmationDecision) {
        await appendBotReply(
          buildNoPendingConfirmationReply(),
          "confirmation_without_pending",
        );
        return;
      }

      const chatbotContext = createChatbotContextSnapshot();
      const deterministicRoute = routeChatInputDeterministically(trimmedInput, {
        detectIntent: (segment) => detectIntent(segment, chatbotContext),
      });
      const hasDeterministicMultiCandidate =
        deterministicRoute.status === "candidate" &&
        deterministicRoute.intents.length >= 2;

      logChatbotTiming(traceId, "deterministic_route_done", {
        confidence: deterministicRoute.confidence,
        intents: deterministicRoute.intents
          .map((intent) => intent.type)
          .join(","),
        reason: deterministicRoute.reason,
        segments: deterministicRoute.segments.length,
        status: deterministicRoute.status,
      });

      if (deterministicRoute.status === "handled") {
        const [intent] = deterministicRoute.intents;
        if (intent) {
          await appendIntentResult(intent, "deterministic_single");
          return;
        }
      }

      const aiIntents = await detectIntentWithAi(
        trimmedInput,
        traceId,
        chatbotContext,
      );
      const normalizedAiIntents = aiIntents?.map((intent) =>
        isIssueOverrideNeeded(intent.rawInput, intent)
          ? detectIntent(intent.rawInput, chatbotContext)
          : intent,
      );

      if (normalizedAiIntents && normalizedAiIntents.length >= 2) {
        const currentIntent = normalizedAiIntents[0];
        const pendingIntent = normalizedAiIntents[1];

        if (
          currentIntent.type !== "UNKNOWN" &&
          pendingIntent.type !== "UNKNOWN"
        ) {
          await appendMultiIntentResult(
            currentIntent,
            pendingIntent,
            pendingIntent.rawInput,
            "ai_multi_intent",
          );
          return;
        }
      }

      if (
        normalizedAiIntents &&
        normalizedAiIntents.length === 1 &&
        normalizedAiIntents[0].type !== "UNKNOWN" &&
        !hasDeterministicMultiCandidate
      ) {
        await appendIntentResult(normalizedAiIntents[0], "ai_single_intent");
        return;
      }

      logChatbotTiming(traceId, "deterministic_fallback_started", {
        route_status: deterministicRoute.status,
      });

      if (hasDeterministicMultiCandidate) {
        const currentIntent = deterministicRoute.intents[0];
        const pendingIntent = deterministicRoute.intents[1];
        const pendingInput = deterministicRoute.segments[1];

        if (
          currentIntent.type !== "UNKNOWN" &&
          pendingIntent.type !== "UNKNOWN"
        ) {
          await appendMultiIntentResult(
            currentIntent,
            pendingIntent,
            pendingInput ?? pendingIntent.rawInput,
            "deterministic_multi_fallback",
          );
          return;
        }
      }

      const fallbackIntent =
        deterministicRoute.intents.length === 1
          ? deterministicRoute.intents[0]
          : detectIntent(trimmedInput, chatbotContext);
      await appendIntentResult(fallbackIntent, "deterministic_single_fallback");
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
      const isCloseCommand = isVoiceCloseCommand(normalizedTranscript);
      const isWakeCommand = isVoiceWakeCommand(normalizedTranscript);

      console.info("[voice][wake-check]", {
        rawTranscript: nextTranscript,
        normalizedTranscript,
        isStandbyMode,
        isWakeCommand,
        isCloseCommand,
      });

      if (isStandbyMode) {
        if (isWakeCommand) {
          setChatbotPanelOpen(true);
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
        setChatbotPanelOpen(true);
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
    setChatbotPanelOpen(true);
    setVoiceModeEnabled(true);
  };

  const handleClosePanel = () => {
    setChatbotPanelOpen(false);
  };

  const handleActionClick = (action: ChatAction) => {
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
        rememberWeatherContext({
          locationName:
            weatherLocationName ??
            weatherLocation.name ??
            weatherLocation.country ??
            "날씨 위치",
          query: weatherLocationName,
          location: weatherLocation,
          summaryText: null,
          viewedAt: new Date().toISOString(),
        });
      }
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

    if (action.kind === "weather-location-select") {
      const resolvedLocationLabel = formatWeatherLocationLabel(action.location);
      const selectedLocationLabel = action.label || resolvedLocationLabel;
      const payload = buildWeatherModalPayload(action.location, action.query);
      const address = [resolvedLocationLabel, action.location.country]
        .filter((part): part is string =>
          Boolean(part && part !== selectedLocationLabel),
        )
        .join(" · ");

      requestMapLocationFocus({
        id: [
          "weather",
          action.location.latitude.toFixed(5),
          action.location.longitude.toFixed(5),
          selectedLocationLabel,
        ].join(":"),
        name: selectedLocationLabel,
        address: address || `${selectedLocationLabel} 날씨 위치`,
        lat: action.location.latitude,
        lng: action.location.longitude,
        primaryType: "weather",
      });
      openInfoModal("weather", payload);
      rememberExecutedAction("OPEN_WEATHER_MODAL", {
        locationName: selectedLocationLabel,
      });
      rememberWeatherContext({
        locationName: selectedLocationLabel,
        query: action.query,
        location: action.location,
        summaryText: null,
        viewedAt: new Date().toISOString(),
      });

      const text = `${selectedLocationLabel} 날씨를 표시했습니다.`;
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

    if (action.kind === "subissue-focus") {
      requestSubIssueFocus({
        countryId: action.countryId,
        issueId: action.issueId,
        subIssueId: action.subIssueId,
      });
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
      const botMessage = createMessage("bot", text, undefined, {
        speechText,
      });
      setMessages((current) => [...current, botMessage]);
      console.info(
        "TTS가 읽어야 하는 문장:",
        botMessage.speechText ?? "(없음)",
      );
      speakChatbotReply(botMessage.speechText);
      return;
    }

    requestIssueFocus({
      countryId: action.countryId,
      issueId: action.issueId,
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
    const botMessage = createMessage("bot", text, undefined, {
      speechText,
    });
    setMessages((current) => [...current, botMessage]);
    console.info("TTS가 읽어야 하는 문장:", botMessage.speechText ?? "(없음)");
    speakChatbotReply(botMessage.speechText);
  };

  return (
    <>
      <section
        id="main-chatbot-panel"
        className={cn(
          "pointer-events-auto fixed left-[4.75rem] top-4 bottom-4 z-40 flex w-[calc(100%-5.5rem)] max-w-sm flex-col overflow-hidden rounded-[1.5rem] border border-white/15 bg-slate-950/78 text-white shadow-[0_24px_70px_rgba(3,8,20,0.52)] backdrop-blur-xl transition-all duration-200 sm:left-24 sm:top-6 sm:bottom-6 sm:w-[24rem]",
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
