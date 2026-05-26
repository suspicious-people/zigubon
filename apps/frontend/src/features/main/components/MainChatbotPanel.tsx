"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
} from "react";
import { Minus, Trash2, X } from "lucide-react";
import { BonyMoonOrb } from "@/components/common/BonyMoonOrb";
import { parseChatIntentWithAi } from "@/features/main/components/chatbot/ai/chatbot.ai.api";
import {
  isIssueOverrideNeeded,
  toChatIntentFromLlmAction,
  toLlmChatbotContext,
} from "@/features/main/components/chatbot/ai/chatbot.ai.mapper";
import { ChatbotComposer } from "@/features/main/components/chatbot/ui/ChatbotComposer";
import { ChatbotMessageList } from "@/features/main/components/chatbot/ui/ChatbotMessageList";
import { VoiceConversationPanel } from "@/features/main/components/chatbot/voice/VoiceConversationPanel";
import {
  buildMultiIntentReply,
  createMessage,
  INITIAL_MESSAGES,
} from "@/features/main/components/chatbot/core/chatbot.logic";
import { keywordIntentDetector } from "@/features/main/components/chatbot/intent/chatbot.intent";
import {
  buildChatbotContext,
  type ChatbotContext,
  type ChatbotExecutedActionContext,
  type ChatbotRecentWeatherContext,
} from "@/features/main/components/chatbot/core/chatbot.context";
import {
  buildConfirmationCancelledReply,
  buildConfirmationReminderReply,
  buildNoPendingConfirmationReply,
  parseConfirmationDecision,
  type PendingChatbotConfirmation,
} from "@/features/main/components/chatbot/core/chatbot.confirmation";
import { checkChatbotInputGuard } from "@/features/main/components/chatbot/core/chatbot.input-guard";
import { routeChatInputDeterministically } from "@/features/main/components/chatbot/intent/chatbot.router";
import type {
  ChatIntent,
  CountryCatalogItem,
  IntentType,
} from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import type {
  ChatAction,
  ChatbotReply,
  ChatbotRequest,
  ChatRelatedVideoPlaybackState,
  ChatRelatedVideoPlaybackRequest,
  ChatMessage,
} from "@/features/main/components/chatbot/core/chatbot.types";
import { normalizeCompact } from "@/features/main/components/chatbot/intent/chatbot.text-normalizer";
import { useChatbotActionHandler } from "@/features/main/components/chatbot/hooks/useChatbotActionHandler";
import { useChatbotCountryCatalog } from "@/features/main/components/chatbot/hooks/useChatbotCountryCatalog";
import { useChatbotSpeech } from "@/features/main/components/chatbot/hooks/useChatbotSpeech";
import {
  useChatbotIntentRunner,
  type PermissionRequestResult,
} from "@/features/main/components/chatbot/hooks/useChatbotIntentRunner";
import { useChatbotVoiceBridge } from "@/features/main/components/chatbot/hooks/useChatbotVoiceBridge";
import {
  chatControlButtonClassName,
  chatHeaderClassName,
  chatMinimizedButtonClassName,
  chatSurfaceClassName,
} from "@/features/main/components/chatbot/chatbot-panel-styles";
import { surfaceSize } from "@/lib/surface-size";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth-store";
import { useUiStore } from "@/store/ui-store";

const AI_INTENT_CONFIDENCE_THRESHOLD = 0.6;
const WEATHER_HISTORY_LIMIT = 10;
const CHATBOT_SESSION_SCHEMA_VERSION = 2;
const CHATBOT_SESSION_STORAGE_KEY = `earth:main-chatbot-session:v${CHATBOT_SESSION_SCHEMA_VERSION}`;
const CHATBOT_SESSION_MAX_AGE_MS = 30 * 60 * 1000;
const CHATBOT_SESSION_MESSAGE_LIMIT = 50;
const SPEECH_PREVIEW_TIMEOUT_MS = 8000;
const MINIMIZED_CHATBOT_SIZE = 32;
const CHATBOT_PANEL_WIDTH = 384;
const CHATBOT_HEADER_ICON_OFFSET = {
  x: 32,
  y: 12,
};
const VOICE_ANSWER_MODAL_WIDTH = 480;
const VOICE_ANSWER_MODAL_HEIGHT = 280;
const VOICE_ANSWER_MODAL_INITIAL_TOP = 18;
const VOICE_ANSWER_MODAL_INITIAL_LEFT_RATIO = 0.085;
const VOICE_ANSWER_MODAL_AUTO_HIDE_MS = 10_000;
const MOON_BUTTON_NAV_DOCK_THRESHOLD_X = 88;
const MOON_BUTTON_NAV_DOCK_VERTICAL_RANGE = 260;
const COUNTRY_PERSPECTIVE_TYPING_TEXT =
  "국가별 반응을 외부 기사로 검색하고 분석 중입니다. 20초 이상 걸릴 수 있어요.";
const COUNTRY_PERSPECTIVE_INPUT_REGEX =
  /(반응|관점|시각|입장|대응|어떻게\s*(?:봐|보는|보나|생각)|에서는|에선)/;
const COUNTRY_PERSPECTIVE_COUNTRY_REGEX =
  /(미국|일본|중국|대만|한국|대한민국|사우디|사우디아라비아|북한|러시아|이란|이스라엘|네덜란드|독일|프랑스|영국|인도|베트남|아르헨티나|호주|오스트리아|벨기에|브라질|캐나다|칠레|덴마크|핀란드|그리스|홍콩|인도네시아|이탈리아|말레이시아|멕시코|뉴질랜드|노르웨이|폴란드|포르투갈|필리핀|싱가포르|남아공|남아프리카공화국|스페인|스웨덴|스위스|튀르키예|터키|미얀마|바누아투|바하마|usa|jpn|chn|twn|kor|sau|prk|rus|irn|isr|nld|deu|fra|gbr|ind|vnm|arg|aus|aut|bel|bra|can|chl|dnk|fin|grc|hkg|idn|ita|mys|mex|nzl|nor|pol|prt|phl|sgp|zaf|esp|swe|che|tur|mmr|vut|bhs)/i;

type ChatLlmContext = {
  previousIntent: IntentType | null;
  previousWeatherLocationName: string | null;
};

type PendingCountryChoice = {
  candidates: CountryCatalogItem[];
  intent: Extract<
    ChatIntent,
    { type: "COUNTRY_ISSUE_DETAIL" | "COUNTRY_ISSUE_LIST" }
  >;
};

type StoredChatbotSession = {
  version: typeof CHATBOT_SESSION_SCHEMA_VERSION;
  savedAt: number;
  input: string;
  messages: ChatMessage[];
  chatLlmContext: ChatLlmContext;
  activeCountryId: string | null;
  lastExecutedAction: ChatbotExecutedActionContext | null;
  lastWeather: ChatbotRecentWeatherContext | null;
  recentWeatherHistory: ChatbotRecentWeatherContext[];
  pendingConfirmation: PendingChatbotConfirmation | null;
  pendingCountryChoice: PendingCountryChoice | null;
  chatbotPanelOpen: boolean;
};

type ChatbotPanelDragState = {
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  hasMoved: boolean;
};

type MoonButtonDragState = ChatbotPanelDragState & {
  wasOpen: boolean;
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

function getInitialMoonButtonPosition() {
  return {
    x: 96,
    y: 96,
  };
}

function sanitizeStoredMessages(messages: ChatMessage[]) {
  const cleaned = messages
    .filter((message) => message.status !== "typing")
    .slice(-CHATBOT_SESSION_MESSAGE_LIMIT);

  if (cleaned.length === 0) {
    return INITIAL_MESSAGES;
  }

  return cleaned.map((message) => {
    if (message.id !== "chatbot-welcome") {
      return message;
    }

    return {
      ...INITIAL_MESSAGES[0],
      id: message.id,
    };
  });
}

function buildSpeechFallback(text: string) {
  const compact = text
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[`*_>#-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (compact.length <= 420) {
    return compact;
  }

  const sentenceMatch = compact.match(/^(.{1,420}?[.!?。]|.{1,420}?다\.)/);
  return sentenceMatch?.[1]?.trim() ?? `${compact.slice(0, 420).trim()}...`;
}

function getVoiceAnswerSuggestions(message: ChatMessage) {
  const actions = message.actions ?? [];
  const exampleActions =
    message.exampleCards
      ?.flatMap((card) =>
        card.examples.map((example) => ({
          kind: "follow-up-intent" as const,
          label: example.label,
          inputText: example.inputText,
        })),
      )
      .slice(0, 4) ?? [];

  return [...actions, ...exampleActions].slice(0, 5);
}

function VoiceAnswerOnlyModal({
  modalRef,
  message,
  onActionClick,
  onClose,
  onHeaderPointerCancel,
  onHeaderPointerDown,
  onHeaderPointerMove,
  onHeaderPointerUp,
  position,
}: {
  modalRef: RefObject<HTMLElement | null>;
  message: ChatMessage | null;
  onActionClick: (action: ChatAction) => void;
  onClose: () => void;
  onHeaderPointerCancel: (event: PointerEvent<HTMLDivElement>) => void;
  onHeaderPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
  onHeaderPointerMove: (event: PointerEvent<HTMLDivElement>) => void;
  onHeaderPointerUp: (event: PointerEvent<HTMLDivElement>) => void;
  position: { x: number; y: number };
}) {
  if (!message) {
    return null;
  }

  const suggestions = getVoiceAnswerSuggestions(message);

  return (
    <section
      ref={modalRef}
      style={{
        left: position.x,
        top: position.y,
      }}
      className={cn(
        "pointer-events-auto fixed z-40 w-[min(calc(100vw-2rem),30rem)] rounded-[1.1rem] border border-cyan-100/20 bg-slate-950/64 px-4 py-3 text-white shadow-[0_18px_48px_rgba(2,6,23,0.42),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl",
        "sm:px-5 sm:py-4",
      )}
      role="status"
      aria-live="polite"
    >
      <div
        onPointerDown={onHeaderPointerDown}
        onPointerMove={onHeaderPointerMove}
        onPointerUp={onHeaderPointerUp}
        onPointerCancel={onHeaderPointerCancel}
        className="mb-2 flex touch-none cursor-grab select-none items-center gap-2 pr-8 text-[11px] font-bold text-cyan-100/75 active:cursor-grabbing"
        title="드래그해서 이동"
      >
        <span
          className="h-2 w-2 rounded-full bg-cyan-200 shadow-[0_0_12px_rgba(125,211,252,0.7)]"
          aria-hidden="true"
        />
        보니의 대답
      </div>
      <button
        type="button"
        onClick={onClose}
        className="absolute right-3 top-3 inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-white/68 transition hover:bg-white/12 hover:text-white"
        aria-label="보니의 대답 닫기"
      >
        <X className="h-3.5 w-3.5" />
      </button>
      <p className="themed-scrollbar max-h-44 overflow-y-auto whitespace-pre-line break-words text-sm font-medium leading-6 text-white/92">
        {message.text}
      </p>
      {suggestions.length ? (
        <div className="mt-3 border-t border-white/10 pt-3">
          <p className="mb-2 text-[11px] font-bold text-cyan-100/68">
            이어서 물어보기
          </p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((action, index) => (
              <button
                key={`${message.id}-voice-suggestion-${action.kind}-${action.label}-${index}`}
                type="button"
                onClick={() => onActionClick(action)}
                className="min-h-8 rounded-full border border-sky-200/18 bg-sky-300/10 px-3 py-1.5 text-left text-xs font-bold leading-4 text-sky-50 transition hover:border-sky-200/35 hover:bg-sky-300/18"
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

function isStoredChatbotSession(value: unknown): value is StoredChatbotSession {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Partial<StoredChatbotSession>;
  return (
    candidate.version === CHATBOT_SESSION_SCHEMA_VERSION &&
    typeof candidate.savedAt === "number" &&
    Array.isArray(candidate.messages) &&
    candidate.chatLlmContext !== null &&
    typeof candidate.chatLlmContext === "object"
  );
}

function loadStoredChatbotSession(): StoredChatbotSession | null {
  try {
    const raw = window.sessionStorage.getItem(CHATBOT_SESSION_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as unknown;
    if (!isStoredChatbotSession(parsed)) {
      window.sessionStorage.removeItem(CHATBOT_SESSION_STORAGE_KEY);
      return null;
    }

    if (Date.now() - parsed.savedAt > CHATBOT_SESSION_MAX_AGE_MS) {
      window.sessionStorage.removeItem(CHATBOT_SESSION_STORAGE_KEY);
      return null;
    }

    return {
      ...parsed,
      input: typeof parsed.input === "string" ? parsed.input : "",
      messages: sanitizeStoredMessages(parsed.messages),
      activeCountryId: parsed.activeCountryId ?? null,
      lastExecutedAction: parsed.lastExecutedAction ?? null,
      lastWeather: parsed.lastWeather ?? null,
      recentWeatherHistory: Array.isArray(parsed.recentWeatherHistory)
        ? parsed.recentWeatherHistory.slice(-WEATHER_HISTORY_LIMIT)
        : [],
      pendingConfirmation: parsed.pendingConfirmation ?? null,
      pendingCountryChoice: parsed.pendingCountryChoice ?? null,
      chatbotPanelOpen: Boolean(parsed.chatbotPanelOpen),
    };
  } catch {
    return null;
  }
}

function saveStoredChatbotSession(snapshot: StoredChatbotSession) {
  try {
    window.sessionStorage.setItem(
      CHATBOT_SESSION_STORAGE_KEY,
      JSON.stringify({
        ...snapshot,
        version: CHATBOT_SESSION_SCHEMA_VERSION,
        messages: sanitizeStoredMessages(snapshot.messages),
        recentWeatherHistory: snapshot.recentWeatherHistory.slice(
          -WEATHER_HISTORY_LIMIT,
        ),
      }),
    );
  } catch {
    // Storage can fail in private browsing or quota-limited environments.
  }
}

function findCountryChoice(
  input: string,
  candidates: CountryCatalogItem[],
): CountryCatalogItem | null {
  const normalizedInput = normalizeCompact(input);
  if (!normalizedInput) return null;

  const exactMatches = candidates.filter((country) =>
    [country.countryName, country.countryId, ...country.aliases].some(
      (alias) => normalizeCompact(alias) === normalizedInput,
    ),
  );

  if (exactMatches.length === 1) {
    return exactMatches[0];
  }

  const containedMatches = candidates.filter((country) =>
    [country.countryName, country.countryId, ...country.aliases].some(
      (alias) => {
        const normalizedAlias = normalizeCompact(alias);
        return (
          normalizedAlias.length >= 2 &&
          normalizedInput.includes(normalizedAlias)
        );
      },
    ),
  );

  return containedMatches.length === 1 ? containedMatches[0] : null;
}

function createCountryChoiceIntent(
  pending: PendingCountryChoice,
  country: CountryCatalogItem,
  rawInput: string,
): ChatIntent {
  if (pending.intent.type === "COUNTRY_ISSUE_DETAIL") {
    return {
      ...pending.intent,
      rawInput,
      country,
      candidateCountries: [],
      unsupportedCountryNames: [],
    };
  }

  return {
    ...pending.intent,
    rawInput,
    country,
    candidateCountries: [],
    unsupportedCountryNames: [],
  };
}

function getPendingCountryChoiceFromIntent(
  intent: ChatIntent,
): PendingCountryChoice | null {
  if (
    intent.type !== "COUNTRY_ISSUE_DETAIL" &&
    intent.type !== "COUNTRY_ISSUE_LIST"
  ) {
    return null;
  }

  if (intent.country || intent.candidateCountries.length < 2) {
    return null;
  }

  return {
    candidates: intent.candidateCountries.slice(0, 4),
    intent,
  };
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
  const chatbotSpeechVoice = useUiStore((state) => state.chatbotSpeechVoice);
  const chatbotSpeechVolume = useUiStore((state) => state.chatbotSpeechVolume);
  const setSpeechAnswerEnabled = useUiStore(
    (state) => state.setSpeechAnswerEnabled,
  );
  const speechAnswerPreviewRequestId = useUiStore(
    (state) => state.speechAnswerPreviewRequestId,
  );
  const requestSpeechAnswerPreview = useUiStore(
    (state) => state.requestSpeechAnswerPreview,
  );
  const isOpen = useUiStore((state) => state.chatbotPanelOpen);
  const voiceWakeStandbyActive = useUiStore(
    (state) => state.voiceWakeStandbyActive,
  );
  const voiceOnlyConversation = voiceModeEnabled && speechAnswerEnabled;
  const chatbotDockedToNav = useUiStore((state) => state.chatbotDockedToNav);
  const chatbotUndockRequest = useUiStore(
    (state) => state.chatbotUndockRequest,
  );
  const setChatbotPanelOpen = useUiStore((state) => state.setChatbotPanelOpen);
  const setChatbotDockedToNav = useUiStore(
    (state) => state.setChatbotDockedToNav,
  );
  const closeInfoModal = useUiStore((state) => state.closeInfoModal);
  const rightPanel = useUiStore((state) => state.rightPanel);
  const closeRightPanel = useUiStore((state) => state.closeRightPanel);
  const openSubIssueRightPanel = useUiStore(
    (state) => state.openSubIssueRightPanel,
  );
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
  const requestGlobeReset = useUiStore((state) => state.requestGlobeReset);
  const requestCurrentTimeFocus = useUiStore(
    (state) => state.requestCurrentTimeFocus,
  );
  const requestRightPanelScroll = useUiStore(
    (state) => state.requestRightPanelScroll,
  );
  const mapDisplayMode = useUiStore((state) => state.mapDisplayMode);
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
  const [pendingCountryChoice, setPendingCountryChoice] =
    useState<PendingCountryChoice | null>(null);
  const [isVoiceProcessing, setIsVoiceProcessing] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [relatedVideoPlaybackRequest, setRelatedVideoPlaybackRequest] =
    useState<ChatRelatedVideoPlaybackRequest | null>(null);
  const [relatedVideoPlaybackState, setRelatedVideoPlaybackState] =
    useState<ChatRelatedVideoPlaybackState>({
      isModalOpen: false,
      requestId: 0,
    });
  const [chatbotSessionReady, setChatbotSessionReady] = useState(false);
  const [, setIsMinimized] = useState(false);
  const [panelPosition, setPanelPosition] = useState({
    x: 91,
    y: 24,
  });
  const [voiceAnswerModalPosition, setVoiceAnswerModalPosition] = useState({
    x: 150,
    y: VOICE_ANSWER_MODAL_INITIAL_TOP,
  });
  const [completedVoiceAnswerSpeech, setCompletedVoiceAnswerSpeech] = useState<{
    finishedAt: number;
    messageId: string;
  } | null>(null);
  const [dismissedVoiceAnswerMessageId, setDismissedVoiceAnswerMessageId] =
    useState<string | null>(null);
  const [panelHeight, setPanelHeight] = useState<number | null>(null);
  const [minimizedPosition, setMinimizedPosition] = useState(
    getInitialMoonButtonPosition,
  );
  const panelRef = useRef<HTMLElement | null>(null);
  const voiceAnswerModalRef = useRef<HTMLElement | null>(null);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const panelDragStateRef = useRef<ChatbotPanelDragState | null>(null);
  const voiceAnswerModalDragStateRef = useRef<ChatbotPanelDragState | null>(
    null,
  );
  const moonButtonDragStateRef = useRef<MoonButtonDragState | null>(null);
  const handledUndockRequestIdRef = useRef(0);
  const suppressNextMoonClickRef = useRef(false);
  const pendingBotMessageIdRef = useRef<string | null>(null);
  const handledSpeechPreviewRequestIdRef = useRef(0);
  const submitChatRequestRef = useRef<
    (request: ChatbotRequest) => Promise<void>
  >(async () => {});
  const setChatbotPanelOpenForVoice = useCallback(
    (open: boolean) => {
      setChatbotPanelOpen(open && !voiceOnlyConversation);
    },
    [setChatbotPanelOpen, voiceOnlyConversation],
  );

  const chatbotSpeechPlaybackOptions = useMemo(
    () => ({
      voice: chatbotSpeechVoice,
      volume: chatbotSpeechVolume,
    }),
    [chatbotSpeechVoice, chatbotSpeechVolume],
  );
  const {
    audioLevel: chatbotSpeechAudioLevel,
    forceSpeak: forceSpeakChatbotReply,
    isSpeaking: isChatbotSpeaking,
    speak: speakChatbotReply,
    stop: stopChatbotSpeech,
  } = useChatbotSpeech(speechAnswerEnabled, chatbotSpeechPlaybackOptions);
  const { countryCatalog, countryCatalogById } =
    useChatbotCountryCatalog(selectedDateTimeIso);
  const voiceTranscriptCountryAliases = useMemo(
    () =>
      countryCatalog.flatMap((country) => [
        country.countryId,
        country.countryName,
        ...country.aliases,
      ]),
    [countryCatalog],
  );
  const hasVoiceCountryContext = Boolean(rightPanel.countryId ?? activeCountryId);
  const handleVoiceWakeCommand = async () => {
    const wakeExampleText = "여기에서 뭘 할 수 있어?";
    const wakeText = `네, 듣고 있어요. 질문을 말씀해 주세요.\n\nEX) ${wakeExampleText}`;
    const wakeSpeechText =
      "네, 듣고 있어요. 질문을 말씀해 주세요. 예를 들어, 여기에서 뭘 할 수 있어 라고 물어볼 수 있어요.";
    const botMessage = createMessage(
      "bot",
      wakeText,
      [
        {
          kind: "follow-up-intent",
          label: wakeExampleText,
          inputText: wakeExampleText,
        },
      ],
      {
        speechText: wakeSpeechText,
      },
    );

    setMessages((current) => [...current, botMessage]);
    await speakChatbotReply(botMessage.speechText);
  };
  const voiceBridge = useChatbotVoiceBridge({
    forceSpeakChatbotReply,
    onWakeCommand: handleVoiceWakeCommand,
    speechAnswerEnabled,
    setChatbotPanelOpen: setChatbotPanelOpenForVoice,
    setVoiceModeEnabled,
    speakChatbotReply,
    stopChatbotSpeech,
    submitChatRequestRef,
    hasCountryContext: hasVoiceCountryContext,
    voiceTranscriptCountryAliases,
    voiceModeEnabled,
  });

  const playSpeechAnswerPreview = useEffectEvent(async () => {
    const previewText = "음성 답변을 켰습니다.";
    const botMessage = createMessage("bot", previewText, undefined, {
      speechText: previewText,
    });

    setMessages((current) => [...current, botMessage]);

    if (voiceBridge.isVoiceMode) {
      await voiceBridge.pauseListeningForSpeech();
      await delay(voiceBridge.voiceTtsStartDelayMs);
    }

    try {
      await Promise.race([
        voiceBridge.speakWithPlaybackTracking(botMessage.speechText),
        delay(SPEECH_PREVIEW_TIMEOUT_MS),
      ]);
    } finally {
      if (voiceBridge.isVoiceMode) {
        stopChatbotSpeech();
        voiceBridge.completeVoiceTurn({ restartDelayMs: 120 });
      }
    }
  });

  useEffect(() => {
    if (
      !speechAnswerEnabled ||
      speechAnswerPreviewRequestId === 0 ||
      speechAnswerPreviewRequestId === handledSpeechPreviewRequestIdRef.current
    ) {
      return;
    }

    handledSpeechPreviewRequestIdRef.current = speechAnswerPreviewRequestId;
    void playSpeechAnswerPreview();
  }, [
    playSpeechAnswerPreview,
    speechAnswerEnabled,
    speechAnswerPreviewRequestId,
  ]);

  useEffect(() => {
    const storedSession = loadStoredChatbotSession();

    if (storedSession) {
      setInput(storedSession.input);
      setMessages(storedSession.messages);
      setChatLlmContext(storedSession.chatLlmContext);
      setActiveCountryId(storedSession.activeCountryId);
      setLastExecutedAction(storedSession.lastExecutedAction);
      setLastWeather(storedSession.lastWeather);
      setRecentWeatherHistory(storedSession.recentWeatherHistory);
      setPendingConfirmation(storedSession.pendingConfirmation);
      setPendingCountryChoice(storedSession.pendingCountryChoice);
      setChatbotPanelOpen(storedSession.chatbotPanelOpen);
    }

    setChatbotSessionReady(true);
  }, [setChatbotPanelOpen]);

  useEffect(() => {
    if (!chatbotSessionReady) {
      return;
    }

    saveStoredChatbotSession({
      version: CHATBOT_SESSION_SCHEMA_VERSION,
      savedAt: Date.now(),
      input,
      messages,
      chatLlmContext,
      activeCountryId,
      lastExecutedAction,
      lastWeather,
      recentWeatherHistory,
      pendingConfirmation,
      pendingCountryChoice,
      chatbotPanelOpen: isOpen,
    });
  }, [
    activeCountryId,
    chatLlmContext,
    chatbotSessionReady,
    input,
    isOpen,
    lastExecutedAction,
    lastWeather,
    messages,
    pendingConfirmation,
    pendingCountryChoice,
    recentWeatherHistory,
  ]);

  const createChatbotContextSnapshot = () =>
    buildChatbotContext({
      activeCountryId,
      activeModal,
      chatbotPanelOpen: isOpen,
      countryCatalog,
      infoModal,
      lastExecutedAction,
      lastWeather,
      relatedVideoPlaybackOpen: relatedVideoPlaybackState.isModalOpen,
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

  const getLatestRelatedVideoGroup = () => {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const message = messages[index];
      if (
        message?.role === "bot" &&
        message.relatedVideos &&
        message.relatedVideos.length > 0
      ) {
        return {
          messageId: message.id,
          videos: message.relatedVideos,
        };
      }
    }

    return null;
  };

  const requestRelatedVideoPlayback = (payload: {
    messageId?: string;
    mode?: "inline" | "modal" | "list" | "close-modal";
    videoId?: string;
  }) => {
    setIsMinimized(false);
    setRelatedVideoPlaybackRequest({
      ...payload,
      requestId: Date.now(),
    });
  };

  const closeRelatedVideoPlayback = () => {
    setRelatedVideoPlaybackState({
      isModalOpen: false,
      requestId: Date.now(),
    });
    setRelatedVideoPlaybackRequest({
      mode: "close-modal",
      requestId: Date.now(),
    });
  };

  const closeChatbotPanelFromIntent = () => {
    setMinimizedPosition(getMinimizedPositionFromPanel());
    setIsMinimized(false);
    setChatbotPanelOpen(false);
  };

  const minimizeChatbotPanelFromIntent = () => {
    setMinimizedPosition(getMinimizedPositionFromPanel());
    setIsMinimized(true);
    setChatbotPanelOpen(false);
  };

  const requestMicrophonePermission =
    async (): Promise<PermissionRequestResult> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        return "unsupported";
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
        stream.getTracks().forEach((track) => track.stop());
        return "granted";
      } catch {
        return "denied";
      }
    };

  const requestNotificationPermission =
    async (): Promise<PermissionRequestResult> => {
      if (!("Notification" in window)) {
        return "unsupported";
      }

      if (Notification.permission === "granted") {
        return "granted";
      }

      if (Notification.permission === "denied") {
        return "denied";
      }

      const permission = await Notification.requestPermission();
      return permission === "granted" ? "granted" : "denied";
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

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const frameId = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    const timeoutId = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 220);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(timeoutId);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setIsMinimized(false);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleResize = () => {
      const nextPanelHeight = getDefaultPanelHeight();
      setPanelHeight(nextPanelHeight);
      setPanelPosition((current) =>
        clampPanelPosition(current.x, current.y, undefined, nextPanelHeight),
      );
      setMinimizedPosition((current) =>
        clampMinimizedPosition(current.x, current.y),
      );
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  const detectIntent = (
    rawInput: string,
    context: ChatbotContext = createChatbotContextSnapshot(),
  ) =>
    keywordIntentDetector.detect(rawInput, {
      activeCountryId: context.selectedCountry?.countryId ?? activeCountryId,
      context,
      previousIntentType: chatLlmContext.previousIntent,
      previousWeatherLocationName:
        chatLlmContext.previousWeatherLocationName ??
        lastWeather?.locationName ??
        null,
      countryCatalog,
      countryCatalogById,
    });

  const rememberIntentContext = (intent: ChatIntent) => {
    if (
      intent.type !== "WEATHER" &&
      intent.type !== "WEATHER_QA" &&
      intent.type !== "GENERAL_QA" &&
      intent.type !== "ISSUE_QA" &&
      intent.type !== "PERSONAL_ISSUE"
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
    closeChatbotPanel: closeChatbotPanelFromIntent,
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
    mapDisplayMode,
    minimizeChatbotPanel: minimizeChatbotPanelFromIntent,
    openInfoModal,
    openSubIssueRightPanel,
    recentWeatherHistory,
    getLatestRelatedVideoGroup,
    requestRelatedVideoPlayback,
    rememberExecutedAction,
    rememberWeatherContext,
    rememberIntentContext,
    requestCurrentTimeFocus,
    requestGlobeReset,
    requestMapDisplayMode,
    requestSpeechAnswerPreview,
    requestMicrophonePermission,
    requestNotificationPermission,
    requestCountryFocus,
    requestIssueFocus,
    requestMapLocationFocus,
    requestRightPanelScroll,
    requestSubIssueFocus,
    rightPanel,
    selectedDateTimeIso,
    setActiveCountryId,
    setPendingConfirmation,
    setSpeechAnswerEnabled,
    setVoiceModeEnabled,
    speechAnswerEnabled,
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

  const createBotMessageFromReply = (reply: ChatbotReply) => {
    const speechText =
      reply.speechText?.trim() || buildSpeechFallback(reply.text);

    return createMessage("bot", reply.text, reply.actions, {
      easterEgg: reply.easterEgg,
      exampleCards: reply.exampleCards,
      relatedVideos: reply.relatedVideos,
      speechText,
    });
  };

  const createTypingMessage = (text = "") =>
    createMessage("bot", text, undefined, {
      status: "typing",
    });

  const buildTypingMessageText = (inputText: string) => {
    if (
      COUNTRY_PERSPECTIVE_INPUT_REGEX.test(inputText) &&
      COUNTRY_PERSPECTIVE_COUNTRY_REGEX.test(inputText)
    ) {
      return COUNTRY_PERSPECTIVE_TYPING_TEXT;
    }

    return "";
  };

  const appendChatTurn = async (
    userMessage: ChatMessage,
    botMessage: ChatMessage,
    options?: {
      afterMessageAppend?: () => void;
      delayBeforeSpeechMs?: number;
      forceSpeech?: boolean;
      resetMessagesBeforeAppend?: boolean;
      waitForSpeech?: boolean;
    },
  ) => {
    const pendingBotMessageId = pendingBotMessageIdRef.current;

    setMessages((current) => {
      if (options?.resetMessagesBeforeAppend) {
        return INITIAL_MESSAGES;
      }

      if (!pendingBotMessageId) {
        return [...current, userMessage, botMessage];
      }

      return current.map((message) =>
        message.id === pendingBotMessageId ? botMessage : message,
      );
    });
    pendingBotMessageIdRef.current = null;
    options?.afterMessageAppend?.();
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

    const speech = voiceBridge
      .speakWithPlaybackTracking(botMessage.speechText, {
        force: options?.forceSpeech,
      })
      .finally(() => {
        setCompletedVoiceAnswerSpeech({
          finishedAt: Date.now(),
          messageId: botMessage.id,
        });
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
        voiceBridge.completeVoiceTurn({
          errorMessage: "음성을 인식하지 못했습니다. 다시 한 번 말씀해 주세요.",
        });
      }
      return;
    }

    if (isSubmitting) {
      stopChatbotSpeech();
      if (source === "VOICE") {
        voiceBridge.completeVoiceTurn({
          errorMessage:
            "이전 요청을 처리하고 있습니다. 잠시 후 다시 말씀해 주세요.",
        });
      }
      return;
    }

    stopChatbotSpeech();
    if (source === "VOICE") {
      await voiceBridge.pauseListeningForSpeech();
    }
    setIsSubmitting(true);
    if (source === "VOICE") {
      setIsVoiceProcessing(true);
    }
    const userMessage = createMessage("user", trimmedInput, undefined, {
      source,
    });
    const shouldShowPendingTurn = source === "TEXT";
    const typingMessage = shouldShowPendingTurn
      ? createTypingMessage(buildTypingMessageText(trimmedInput))
      : null;
    pendingBotMessageIdRef.current = typingMessage?.id ?? null;
    if (typingMessage) {
      setMessages((current) => [...current, userMessage, typingMessage]);
    }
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
          afterMessageAppend?: (botMessage: ChatMessage) => void;
          forceSpeech?: boolean;
          resetMessagesBeforeAppend?: boolean;
        },
      ) => {
        const botMessage = createBotMessageFromReply(reply);
        await appendChatTurn(userMessage, botMessage, {
          afterMessageAppend: () => options?.afterMessageAppend?.(botMessage),
          delayBeforeSpeechMs:
            source === "VOICE" ? voiceBridge.voiceTtsStartDelayMs : undefined,
          forceSpeech: options?.forceSpeech,
          resetMessagesBeforeAppend: options?.resetMessagesBeforeAppend,
          waitForSpeech: source === "VOICE",
        });
        logChatbotTiming(traceId, "submit_completed", {
          elapsed_ms: (performance.now() - submitStartedAt).toFixed(1),
          mode,
        });

        return botMessage;
      };

      const appendIntentResult = async (
        intent: ChatIntent,
        mode: string,
        options?: {
          skipConfirmation?: boolean;
        },
      ) => {
        const result = await runIntent(intent, traceId, options);
        setPendingCountryChoice(getPendingCountryChoiceFromIntent(intent));
        const shouldForceClearSpeechFeedback =
          result.resetMessagesBeforeAppend &&
          (source === "VOICE" || voiceBridge.isVoiceMode);

        await appendBotReply(result.botReply, mode, {
          afterMessageAppend: result.relatedVideoPlayback
            ? (messageToOpen) => {
                requestRelatedVideoPlayback({
                  messageId: messageToOpen.id,
                  ...result.relatedVideoPlayback,
                });
              }
            : undefined,
          forceSpeech: result.forceSpeech || shouldForceClearSpeechFeedback,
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
            source === "VOICE" ? voiceBridge.voiceTtsStartDelayMs : undefined,
          waitForSpeech: source === "VOICE",
        });
        logChatbotTiming(traceId, "submit_completed", {
          elapsed_ms: (performance.now() - submitStartedAt).toFixed(1),
          mode,
        });
      };

      const discardVoiceNoiseTurn = (intent: ChatIntent) => {
        pendingBotMessageIdRef.current = null;
        if (typingMessage) {
          setMessages((current) =>
            current.filter(
              (chatMessage) =>
                chatMessage.id !== userMessage.id &&
                chatMessage.id !== typingMessage.id,
            ),
          );
        }
        logChatbotTiming(traceId, "voice_noise_discarded", {
          intent: intent.type,
        });
      };

      const chatbotContext = createChatbotContextSnapshot();

      if (relatedVideoPlaybackState.isModalOpen) {
        const closeVideoIntent = detectIntent(trimmedInput, chatbotContext);
        const shouldCloseVideoPlayback =
          closeVideoIntent.type === "CLOSE_MODAL" ||
          (closeVideoIntent.type === "PLAY_RELATED_VIDEO" &&
            closeVideoIntent.playbackMode === "close-modal");

        if (shouldCloseVideoPlayback) {
          setPendingConfirmation(null);
          closeRelatedVideoPlayback();
          await appendBotReply(
            {
              text: "확대 영상을 닫았습니다.",
              speechText: "확대 영상을 닫았습니다.",
            },
            "related_video_modal_closed",
          );
          return;
        }
      }

      if (pendingConfirmation) {
        const pendingInterruptIntent = detectIntent(
          trimmedInput,
          chatbotContext,
        );
        if (pendingInterruptIntent.type === "CLOSE_MODAL") {
          setPendingConfirmation(null);
          await appendIntentResult(
            pendingInterruptIntent,
            "confirmation_interrupted_by_close",
            {
              skipConfirmation: true,
            },
          );
          return;
        }

        const confirmationDecision = parseConfirmationDecision(trimmedInput, {
          allowActionEcho: true,
        });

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

      const confirmationDecision = parseConfirmationDecision(trimmedInput);

      if (confirmationDecision) {
        await appendBotReply(
          buildNoPendingConfirmationReply(),
          "confirmation_without_pending",
        );
        return;
      }

      if (pendingCountryChoice) {
        const selectedCountry = findCountryChoice(
          trimmedInput,
          pendingCountryChoice.candidates,
        );
        setPendingCountryChoice(null);

        if (selectedCountry) {
          await appendIntentResult(
            createCountryChoiceIntent(
              pendingCountryChoice,
              selectedCountry,
              trimmedInput,
            ),
            "country_choice_followup",
          );
          return;
        }
      }

      const inputGuard = checkChatbotInputGuard(trimmedInput);
      if (!inputGuard.ok) {
        await appendBotReply(
          inputGuard.reply,
          `input_guard_${inputGuard.reason}`,
        );
        return;
      }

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

      if (source === "VOICE" && fallbackIntent.type === "UNKNOWN") {
        discardVoiceNoiseTurn(fallbackIntent);
        return;
      }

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
          source === "VOICE" ? voiceBridge.voiceTtsStartDelayMs : undefined,
        waitForSpeech: source === "VOICE",
      });
    } finally {
      pendingBotMessageIdRef.current = null;
      setIsSubmitting(false);
      if (source === "VOICE") {
        setIsVoiceProcessing(false);
      }
      if (source === "VOICE") {
        voiceBridge.completeVoiceTurn();
      }
    }
  };

  submitChatRequestRef.current = submitChatRequest;

  const handleSubmit = () => {
    void submitChatRequest({
      message: input,
      source: "TEXT",
    });
  };

  const handleClearChatMessages = () => {
    const clearedText = "채팅 기록을 지웠습니다.";

    stopChatbotSpeech();
    pendingBotMessageIdRef.current = null;
    setPendingConfirmation(null);
    setPendingCountryChoice(null);
    setLastExecutedAction({
      actionId: "CLEAR_CHAT_MESSAGES",
      executedAt: new Date().toISOString(),
    });

    if (!speechAnswerEnabled) {
      setMessages(INITIAL_MESSAGES);
      return;
    }

    const botMessage = createMessage("bot", clearedText, undefined, {
      speechText: clearedText,
    });

    setMessages([...INITIAL_MESSAGES, botMessage]);
    void voiceBridge.speakWithPlaybackTracking(botMessage.speechText);
  };

  const handleClosePanel = () => {
    setMinimizedPosition(getMinimizedPositionFromPanel());
    setIsMinimized(false);
    setChatbotPanelOpen(false);
  };

  function getDefaultPanelMargin() {
    if (typeof window === "undefined") {
      return 24;
    }

    return window.innerWidth >= 640 ? 24 : 16;
  }

  function getDefaultPanelHeight() {
    if (typeof window === "undefined") {
      return 640;
    }

    const margin = getDefaultPanelMargin();
    return Math.max(420, window.innerHeight - margin * 2);
  }

  function clampPanelPosition(
    x: number,
    y: number,
    width = panelRef.current?.offsetWidth ?? CHATBOT_PANEL_WIDTH,
    height = panelRef.current?.offsetHeight ?? panelHeight ?? 640,
  ) {
    if (typeof window === "undefined") {
      return { x, y };
    }

    const margin = 12;
    const maxX = Math.max(margin, window.innerWidth - width - margin);
    const maxY = Math.max(margin, window.innerHeight - height - margin);

    return {
      x: Math.min(Math.max(margin, x), maxX),
      y: Math.min(Math.max(margin, y), maxY),
    };
  }

  function clampMinimizedPosition(x: number, y: number) {
    if (typeof window === "undefined") {
      return { x, y };
    }

    const margin = 12;
    return {
      x: Math.min(
        Math.max(margin, x),
        window.innerWidth - MINIMIZED_CHATBOT_SIZE - margin,
      ),
      y: Math.min(
        Math.max(margin, y),
        window.innerHeight - MINIMIZED_CHATBOT_SIZE - margin,
      ),
    };
  }

  function getMinimizedPositionFromPanel(position = panelPosition) {
    return clampMinimizedPosition(
      position.x + CHATBOT_HEADER_ICON_OFFSET.x,
      position.y + CHATBOT_HEADER_ICON_OFFSET.y,
    );
  }

  function getPanelPositionFromMinimizedPosition(position = minimizedPosition) {
    return clampPanelPosition(
      position.x - CHATBOT_HEADER_ICON_OFFSET.x,
      position.y - CHATBOT_HEADER_ICON_OFFSET.y,
    );
  }

  function clampVoiceAnswerModalPosition(
    x: number,
    y: number,
    width = voiceAnswerModalRef.current?.offsetWidth ??
      VOICE_ANSWER_MODAL_WIDTH,
    height = voiceAnswerModalRef.current?.offsetHeight ??
      VOICE_ANSWER_MODAL_HEIGHT,
  ) {
    if (typeof window === "undefined") {
      return { x, y };
    }

    const margin = 12;
    const maxX = Math.max(margin, window.innerWidth - width - margin);
    const maxY = Math.max(margin, window.innerHeight - height - margin);

    return {
      x: Math.min(Math.max(margin, x), maxX),
      y: Math.min(Math.max(margin, y), maxY),
    };
  }

  function isNearNavDockPosition(position: { x: number; y: number }) {
    if (typeof window === "undefined") {
      return false;
    }

    return (
      position.x <= MOON_BUTTON_NAV_DOCK_THRESHOLD_X &&
      Math.abs(
        position.y + MINIMIZED_CHATBOT_SIZE / 2 - window.innerHeight / 2,
      ) <= MOON_BUTTON_NAV_DOCK_VERTICAL_RANGE
    );
  }

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const margin = 24;
    setMinimizedPosition(
      clampMinimizedPosition(
        window.innerWidth / 2 - MINIMIZED_CHATBOT_SIZE / 2,
        window.innerHeight - MINIMIZED_CHATBOT_SIZE - margin,
      ),
    );
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return undefined;
    }

    const updateVoiceAnswerModalPosition = () => {
      setVoiceAnswerModalPosition((current) =>
        clampVoiceAnswerModalPosition(current.x, current.y),
      );
    };

    setVoiceAnswerModalPosition(
      clampVoiceAnswerModalPosition(
        Math.round(window.innerWidth * VOICE_ANSWER_MODAL_INITIAL_LEFT_RATIO),
        VOICE_ANSWER_MODAL_INITIAL_TOP,
      ),
    );
    window.addEventListener("resize", updateVoiceAnswerModalPosition);

    return () => {
      window.removeEventListener("resize", updateVoiceAnswerModalPosition);
    };
  }, []);

  useEffect(() => {
    if (isOpen && chatbotDockedToNav) {
      setChatbotDockedToNav(false);
    }
  }, [chatbotDockedToNav, isOpen, setChatbotDockedToNav]);

  useEffect(() => {
    if (
      !chatbotUndockRequest ||
      chatbotUndockRequest.id === handledUndockRequestIdRef.current
    ) {
      return undefined;
    }

    handledUndockRequestIdRef.current = chatbotUndockRequest.id;
    const requestedPosition = clampMinimizedPosition(
      chatbotUndockRequest.x,
      chatbotUndockRequest.y,
    );
    setMinimizedPosition(requestedPosition);

    if (chatbotUndockRequest.open) {
      const nextPanelPosition =
        getPanelPositionFromMinimizedPosition(requestedPosition);

      setPanelPosition(nextPanelPosition);
      setMinimizedPosition(getMinimizedPositionFromPanel(nextPanelPosition));
    }

    if (!chatbotUndockRequest.dragging) {
      return undefined;
    }

    const handlePointerMove = (event: globalThis.PointerEvent) => {
      setMinimizedPosition(
        clampMinimizedPosition(
          event.clientX - MINIMIZED_CHATBOT_SIZE / 2,
          event.clientY - MINIMIZED_CHATBOT_SIZE / 2,
        ),
      );
    };
    const stopFollowingPointer = () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", stopFollowingPointer);
    };
    const handlePointerUp = (event: globalThis.PointerEvent) => {
      const releasePosition = clampMinimizedPosition(
        event.clientX - MINIMIZED_CHATBOT_SIZE / 2,
        event.clientY - MINIMIZED_CHATBOT_SIZE / 2,
      );

      setMinimizedPosition(releasePosition);

      if (
        !chatbotUndockRequest.open &&
        isNearNavDockPosition(releasePosition)
      ) {
        setChatbotDockedToNav(true);
        setChatbotPanelOpen(false);
      }

      stopFollowingPointer();
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", stopFollowingPointer);

    return stopFollowingPointer;
  }, [chatbotUndockRequest, setChatbotDockedToNav, setChatbotPanelOpen]);

  function getMoonButtonPosition() {
    if (!isOpen) {
      return minimizedPosition;
    }

    return getMinimizedPositionFromPanel();
  }

  const handleMinimizePanel = () => {
    setMinimizedPosition(getMinimizedPositionFromPanel());
    setIsMinimized(true);
    setChatbotPanelOpen(false);
  };

  const handleRestorePanel = () => {
    const nextPanelPosition = getPanelPositionFromMinimizedPosition();

    setPanelPosition(nextPanelPosition);
    setMinimizedPosition(getMinimizedPositionFromPanel(nextPanelPosition));
    setIsMinimized(false);
    setChatbotPanelOpen(true);
  };

  const handleMoonButtonClick = () => {
    if (suppressNextMoonClickRef.current) {
      suppressNextMoonClickRef.current = false;
      return;
    }

    if (isOpen) {
      handleClosePanel();
      return;
    }

    handleRestorePanel();
  };

  const handleMoonButtonPointerDown = (
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    if (event.button !== 0) {
      return;
    }

    const currentPosition = getMoonButtonPosition();

    event.currentTarget.setPointerCapture(event.pointerId);
    moonButtonDragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: currentPosition.x,
      originY: currentPosition.y,
      hasMoved: false,
      wasOpen: isOpen,
    };
  };

  const handleMoonButtonPointerMove = (
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    const dragState = moonButtonDragStateRef.current;

    if (!dragState || dragState.pointerId !== event.pointerId) {
      return;
    }

    const deltaX = event.clientX - dragState.startX;
    const deltaY = event.clientY - dragState.startY;

    if (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3) {
      dragState.hasMoved = true;
    }

    if (!dragState.hasMoved) {
      return;
    }

    const nextMoonPosition = clampMinimizedPosition(
      dragState.originX + deltaX,
      dragState.originY + deltaY,
    );

    if (!dragState.wasOpen) {
      setMinimizedPosition(nextMoonPosition);
      return;
    }

    setPanelPosition(
      clampPanelPosition(
        nextMoonPosition.x + MINIMIZED_CHATBOT_SIZE + 12,
        nextMoonPosition.y - 8,
      ),
    );
  };

  const handleMoonButtonPointerUp = (
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    const dragState = moonButtonDragStateRef.current;

    if (!dragState || dragState.pointerId !== event.pointerId) {
      return;
    }

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (dragState.hasMoved) {
      suppressNextMoonClickRef.current = true;
      window.setTimeout(() => {
        suppressNextMoonClickRef.current = false;
      }, 0);

      const releasePosition = clampMinimizedPosition(
        dragState.originX + event.clientX - dragState.startX,
        dragState.originY + event.clientY - dragState.startY,
      );
      const isNearNavDock =
        !dragState.wasOpen && isNearNavDockPosition(releasePosition);

      if (isNearNavDock) {
        setChatbotDockedToNav(true);
        setChatbotPanelOpen(false);
      }
    }

    moonButtonDragStateRef.current = null;
  };

  const handleMoonButtonPointerCancel = (
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    moonButtonDragStateRef.current = null;
  };

  const handlePanelHeaderPointerDown = (
    event: PointerEvent<HTMLDivElement>,
  ) => {
    if (event.button !== 0) {
      return;
    }

    if (
      event.target instanceof Element &&
      event.target.closest("button, a, input, textarea, select")
    ) {
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    panelDragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: panelPosition.x,
      originY: panelPosition.y,
      hasMoved: false,
    };
  };

  const handlePanelHeaderPointerMove = (
    event: PointerEvent<HTMLDivElement>,
  ) => {
    const dragState = panelDragStateRef.current;

    if (!dragState || dragState.pointerId !== event.pointerId) {
      return;
    }

    const deltaX = event.clientX - dragState.startX;
    const deltaY = event.clientY - dragState.startY;

    if (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3) {
      dragState.hasMoved = true;
    }

    setPanelPosition(
      clampPanelPosition(
        dragState.originX + deltaX,
        dragState.originY + deltaY,
      ),
    );
  };

  const handlePanelHeaderPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const dragState = panelDragStateRef.current;

    if (!dragState || dragState.pointerId !== event.pointerId) {
      return;
    }

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    panelDragStateRef.current = null;
  };

  const handlePanelHeaderPointerCancel = (
    event: PointerEvent<HTMLDivElement>,
  ) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    panelDragStateRef.current = null;
  };

  const handleVoiceAnswerHeaderPointerDown = (
    event: PointerEvent<HTMLDivElement>,
  ) => {
    if (event.button !== 0) {
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    voiceAnswerModalDragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: voiceAnswerModalPosition.x,
      originY: voiceAnswerModalPosition.y,
      hasMoved: false,
    };
  };

  const handleVoiceAnswerHeaderPointerMove = (
    event: PointerEvent<HTMLDivElement>,
  ) => {
    const dragState = voiceAnswerModalDragStateRef.current;

    if (!dragState || dragState.pointerId !== event.pointerId) {
      return;
    }

    const deltaX = event.clientX - dragState.startX;
    const deltaY = event.clientY - dragState.startY;

    if (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3) {
      dragState.hasMoved = true;
    }

    setVoiceAnswerModalPosition(
      clampVoiceAnswerModalPosition(
        dragState.originX + deltaX,
        dragState.originY + deltaY,
      ),
    );
  };

  const handleVoiceAnswerHeaderPointerUp = (
    event: PointerEvent<HTMLDivElement>,
  ) => {
    const dragState = voiceAnswerModalDragStateRef.current;

    if (!dragState || dragState.pointerId !== event.pointerId) {
      return;
    }

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    voiceAnswerModalDragStateRef.current = null;
  };

  const handleVoiceAnswerHeaderPointerCancel = (
    event: PointerEvent<HTMLDivElement>,
  ) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    voiceAnswerModalDragStateRef.current = null;
  };

  const handleActionClick = useChatbotActionHandler({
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
    speakChatbotReply: voiceBridge.speakWithPlaybackTracking,
    submitChatRequest,
  });

  const moonButtonPosition = getMoonButtonPosition();
  const isMoonButtonDocked = chatbotDockedToNav && !isOpen;
  const latestVoiceOnlyBotMessage = useMemo(
    () =>
      [...messages]
        .reverse()
        .find(
          (message) =>
            message.role === "bot" &&
            message.status !== "typing" &&
            message.id !== "chatbot-welcome" &&
            Boolean(message.text.trim()),
        ) ?? null,
    [messages],
  );
  const shouldShowVoiceAnswerModal = Boolean(
    voiceOnlyConversation &&
      !voiceWakeStandbyActive &&
      !isOpen &&
      latestVoiceOnlyBotMessage &&
      latestVoiceOnlyBotMessage.id !== dismissedVoiceAnswerMessageId,
  );

  useEffect(() => {
    if (voiceWakeStandbyActive && latestVoiceOnlyBotMessage) {
      setDismissedVoiceAnswerMessageId(latestVoiceOnlyBotMessage.id);
    }
  }, [latestVoiceOnlyBotMessage, voiceWakeStandbyActive]);

  useEffect(() => {
    if (isOpen && latestVoiceOnlyBotMessage) {
      setDismissedVoiceAnswerMessageId(latestVoiceOnlyBotMessage.id);
    }
  }, [isOpen, latestVoiceOnlyBotMessage]);

  useEffect(() => {
    if (
      !shouldShowVoiceAnswerModal ||
      !latestVoiceOnlyBotMessage ||
      completedVoiceAnswerSpeech?.messageId !== latestVoiceOnlyBotMessage.id
    ) {
      return undefined;
    }

    const timerId = window.setTimeout(() => {
      setDismissedVoiceAnswerMessageId(latestVoiceOnlyBotMessage.id);
    }, VOICE_ANSWER_MODAL_AUTO_HIDE_MS);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [
    completedVoiceAnswerSpeech,
    latestVoiceOnlyBotMessage,
    shouldShowVoiceAnswerModal,
  ]);

  return (
    <>
      <button
        type="button"
        aria-label={isOpen ? "챗봇 닫기" : "챗봇 열기"}
        onClick={handleMoonButtonClick}
        onPointerDown={handleMoonButtonPointerDown}
        onPointerMove={handleMoonButtonPointerMove}
        onPointerUp={handleMoonButtonPointerUp}
        onPointerCancel={handleMoonButtonPointerCancel}
        style={{
          left: moonButtonPosition.x,
          top: moonButtonPosition.y,
        }}
        className={cn(
          "group fixed z-50 flex h-8 w-8 cursor-pointer touch-none items-center justify-center rounded-full border border-transparent bg-transparent p-0 transition-[opacity,transform,filter] duration-200 active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45",
          isOpen || isMoonButtonDocked
            ? "pointer-events-none scale-75 opacity-0"
            : "pointer-events-auto opacity-100 hover:scale-105 hover:brightness-105",
          chatMinimizedButtonClassName,
        )}
      >
        <BonyMoonOrb
          audioLevel={chatbotSpeechAudioLevel}
          isSpeaking={isChatbotSpeaking}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-[2.05rem] -translate-x-1/2 text-[10px] font-semibold leading-none tracking-[0.08em] text-white/86 [text-shadow:0_0_8px_rgba(255,255,255,0.32),0_1px_5px_rgba(0,0,0,0.55)]"
        >
          Bony
        </span>
      </button>

      <section
        ref={panelRef}
        id="main-chatbot-panel"
        style={{
          left: panelPosition.x,
          top: panelPosition.y,
          height: panelHeight ? `${panelHeight}px` : undefined,
        }}
        className={cn(
          "pointer-events-auto fixed z-20 flex max-h-[calc(100vh-1.5rem)] flex-col overflow-hidden transition-[opacity,transform] duration-200",
          chatSurfaceClassName,
          surfaceSize.chatPanel,
          isOpen
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-4 opacity-0",
        )}
      >
        <div
          onPointerDown={handlePanelHeaderPointerDown}
          onPointerMove={handlePanelHeaderPointerMove}
          onPointerUp={handlePanelHeaderPointerUp}
          onPointerCancel={handlePanelHeaderPointerCancel}
          className={cn(
            "touch-none cursor-grab select-none px-4 py-3 active:cursor-grabbing",
            chatHeaderClassName,
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <BonyMoonOrb
                audioLevel={chatbotSpeechAudioLevel}
                className="ml-4"
                isSpeaking={isChatbotSpeaking}
                variant="docked"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">
                  글로벌 이슈 도우미: 보니!
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleClearChatMessages}
                disabled={isSubmitting}
                className={cn(
                  "p-2 disabled:cursor-not-allowed disabled:opacity-40",
                  chatControlButtonClassName,
                )}
                aria-label="채팅 기록 정리"
                title="채팅 기록 정리"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleMinimizePanel}
                className={cn("p-2", chatControlButtonClassName)}
                aria-label="챗봇 최소화"
              >
                <Minus className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <ChatbotMessageList
          messages={messages}
          onRelatedVideoPlaybackStateChange={setRelatedVideoPlaybackState}
          relatedVideoPlaybackRequest={relatedVideoPlaybackRequest}
          onActionClick={handleActionClick}
          messageListRef={messageListRef}
        />

        <ChatbotComposer
          inputRef={inputRef}
          input={input}
          onInputChange={setInput}
          onSubmit={handleSubmit}
          disabled={isSubmitting}
        />
      </section>

      {shouldShowVoiceAnswerModal ? (
        <VoiceAnswerOnlyModal
          modalRef={voiceAnswerModalRef}
          message={latestVoiceOnlyBotMessage}
          onActionClick={handleActionClick}
          onClose={() => {
            if (latestVoiceOnlyBotMessage) {
              setDismissedVoiceAnswerMessageId(latestVoiceOnlyBotMessage.id);
            }
          }}
          onHeaderPointerCancel={handleVoiceAnswerHeaderPointerCancel}
          onHeaderPointerDown={handleVoiceAnswerHeaderPointerDown}
          onHeaderPointerMove={handleVoiceAnswerHeaderPointerMove}
          onHeaderPointerUp={handleVoiceAnswerHeaderPointerUp}
          position={voiceAnswerModalPosition}
        />
      ) : null}

      {voiceBridge.isVoiceMode ? (
        <VoiceConversationPanel
          {...voiceBridge.voicePanelProps}
          isProcessing={isVoiceProcessing}
          isSpeaking={isChatbotSpeaking}
        />
      ) : null}
    </>
  );
}
