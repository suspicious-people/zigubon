import {
  buildCountryAmbiguityReply,
  buildCountrySelectionReply,
  buildIssueNotFoundReply,
  buildIssueNumberOutOfRangeReply,
  buildIssueOpenReply,
  buildModalReply,
  buildSubIssueListReply,
  buildSubIssueNumberOutOfRangeReply,
  buildSubIssueOpenReply,
  buildUnsupportedCountryReply,
  formatIssueList,
} from "@/features/main/components/chatbot/core/chatbot.logic";
import {
  buildConfirmationReply,
  createPendingConfirmation,
  getConfirmationDraftForIntent,
  type PendingChatbotConfirmation,
} from "@/features/main/components/chatbot/core/chatbot.confirmation";
import type {
  ChatIntent,
  CountryCatalogItem,
} from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import type { ChatbotRecentWeatherContext } from "@/features/main/components/chatbot/core/chatbot.context";
import { resolveChatbotInfoModalRequest } from "@/features/main/components/chatbot/core/chatbot.modal";
import type {
  ChatAction,
  ChatRelatedVideo,
  ChatbotReply,
  ChatbotRunResult,
} from "@/features/main/components/chatbot/core/chatbot.types";
import { API_BASE_URL } from "@/lib/constants";
import type {
  ActiveModal,
  InfoModalState,
  InfoModalType,
  MapDisplayMode,
  MapViewContext,
  PendingCountryFocus,
  PendingIssueFocus,
  PendingMapLocationFocus,
  PendingSubIssueFocus,
  RightPanelScrollTarget,
  RightPanelState,
} from "@/store/ui-store";
import type { InfoModalPayload } from "@/store/ui-store";
import { shouldEscalateUnknownToWeatherQa } from "@/features/main/components/chatbot/hooks/useChatbotIntentRunner.helpers";
import {
  buildDatedCountryIssueDetailReply,
  buildDatedCountryIssueListReply,
  buildFutureCountryIssueReply,
  loadCurrentCountryIssueCatalog,
  resolveCountryIssueDateRequest,
  resolveCurrentCountryIssue,
} from "@/features/main/components/chatbot/hooks/useChatbotIssueRunner.helpers";
import { buildScreenContextReply } from "@/features/main/components/chatbot/hooks/useChatbotScreenContext.helpers";
import {
  runGeneralQaIntent,
  runIssueQaIntent,
} from "@/features/main/components/chatbot/hooks/useChatbotQaIntentRunner";
import { fetchPersonalizedIssueRecommendations } from "@/features/main/components/modals/personalized-issues/personalized-issues.api";
import {
  runWeatherIntent,
  runWeatherQaIntent,
} from "@/features/main/components/chatbot/hooks/useChatbotWeatherIntentRunner";

export type ChatbotTimingLogger = (
  traceId: string,
  stage: string,
  details?: Record<string, string | number | boolean | null | undefined>,
) => void;

export type UseChatbotIntentRunnerOptions = {
  activeModal: ActiveModal;
  closeChatbotPanel: () => void;
  closeInfoModal: () => void;
  closeModal: () => void;
  closeRightPanel: () => void;
  countryCatalogById: Map<string, CountryCatalogItem>;
  infoModal: InfoModalState;
  isLoggedIn: boolean;
  logChatbotTiming: ChatbotTimingLogger;
  logout: () => void;
  mapDisplayMode: MapDisplayMode;
  mapViewContext: MapViewContext;
  minimizeChatbotPanel: () => void;
  openInfoModal: (type: InfoModalType, payload?: InfoModalPayload) => void;
  openSubIssueRightPanel: (payload: {
    countryId: string;
    issueId: string;
    subIssueId: string;
  }) => void;
  lastWeather: ChatbotRecentWeatherContext | null;
  recentWeatherHistory: ChatbotRecentWeatherContext[];
  getLatestRelatedVideoGroup: () => {
    messageId: string;
    videos: ChatRelatedVideo[];
  } | null;
  requestRelatedVideoPlayback: (payload: {
    messageId?: string;
    mode?: "inline" | "modal" | "list" | "close-modal";
    videoId?: string;
  }) => void;
  rememberExecutedAction: (
    actionId: string,
    params?: Record<string, unknown>,
  ) => void;
  rememberWeatherContext: (context: ChatbotRecentWeatherContext) => void;
  rememberIntentContext: (intent: ChatIntent) => void;
  requestCurrentTimeFocus: () => void;
  requestGlobeReset: () => void;
  requestMapDisplayMode: (mode: "map" | "globe") => void;
  requestCountryFocus: (payload: PendingCountryFocus) => void;
  requestIssueFocus: (payload: PendingIssueFocus) => void;
  requestMapLocationFocus: (payload: PendingMapLocationFocus) => void;
  requestRightPanelScroll: (target: RightPanelScrollTarget) => void;
  requestSubIssueFocus: (payload: PendingSubIssueFocus) => void;
  rightPanel: RightPanelState;
  selectedDateTimeIso: string | null;
  setActiveCountryId: (countryId: string) => void;
  setPendingConfirmation: (pending: PendingChatbotConfirmation) => void;
  setSpeechAnswerEnabled: (enabled: boolean) => void;
  setVoiceModeEnabled: (enabled: boolean) => void;
  requestSpeechAnswerPreview: () => void;
  requestMicrophonePermission: () => Promise<PermissionRequestResult>;
  requestNotificationPermission: () => Promise<PermissionRequestResult>;
  speechAnswerEnabled: boolean;
  voiceModeEnabled: boolean;
};

export type PermissionRequestResult = "granted" | "denied" | "unsupported";

type RunIntentOptions = {
  skipConfirmation?: boolean;
};

const PERSONALIZED_ISSUE_SPEECH_LIMIT = 3;

function compactSpeechText(value: string, maxLength = 120) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength).trimEnd()}...`;
}

async function buildPersonalizedIssueReadingReply(
  fallbackReply: ChatbotReply,
  isLoggedIn: boolean,
  traceId: string,
  logChatbotTiming: ChatbotTimingLogger,
): Promise<ChatbotReply> {
  if (!isLoggedIn) {
    return {
      ...fallbackReply,
      text: "로그인 후 맞춤 이슈를 확인할 수 있어요.\n\n맞춤 이슈 화면을 열어둘게요.",
      speechText: "로그인 후 맞춤 이슈를 확인할 수 있어요.",
    };
  }

  const startedAt = performance.now();

  try {
    const result = await fetchPersonalizedIssueRecommendations(
      PERSONALIZED_ISSUE_SPEECH_LIMIT,
    );
    logChatbotTiming(traceId, "personalized_issue_recommendations_done", {
      elapsed_ms: (performance.now() - startedAt).toFixed(1),
      issue_count: result.issues.length,
    });

    if (result.issues.length === 0) {
      return {
        ...fallbackReply,
        text: "지금은 내 관심사와 충분히 가까운 맞춤 이슈가 없습니다.\n\n새 이슈가 수집되면 다시 추천해드릴게요.",
        speechText:
          "지금은 내 관심사와 충분히 가까운 맞춤 이슈가 없습니다. 새 이슈가 수집되면 다시 추천해드릴게요.",
      };
    }

    const personaName = result.persona?.name?.trim() || "현재 프로필";
    const issueLines = result.issues.map((issue, index) => {
      const reason = compactSpeechText(
        issue.recommendationReason || issue.summary || "",
      );
      return `${index + 1}. ${issue.country.name} ${issue.title}${reason ? ` - ${reason}` : ""}`;
    });
    const speechLines = result.issues.map((issue, index) => {
      const reason = compactSpeechText(
        issue.recommendationReason || issue.summary || "",
      );
      return `${index + 1}번, ${issue.country.name}의 ${issue.title}.${reason ? ` ${reason}` : ""}`;
    });

    return {
      ...fallbackReply,
      text: `${personaName} 기준 맞춤 이슈 ${result.issues.length}개를 읽어드릴게요.\n\n${issueLines.join("\n")}`,
      speechText: `${personaName} 기준 맞춤 이슈를 읽어드릴게요. ${speechLines.join(" ")}`,
    };
  } catch {
    logChatbotTiming(traceId, "personalized_issue_recommendations_failed");
    return fallbackReply;
  }
}

function buildPermissionReply(
  kind: "microphone" | "notification",
  result: PermissionRequestResult,
): ChatbotReply {
  const subject = kind === "microphone" ? "마이크" : "알림";

  if (result === "granted") {
    const text = `${subject} 권한이 허용되어 있습니다.`;
    return {
      text,
      speechText: text,
    };
  }

  if (result === "denied") {
    const text = `${subject} 권한이 차단되어 있습니다. 브라우저 주소창의 사이트 설정에서 권한을 허용해 주세요.`;
    return {
      text,
      speechText: `${subject} 권한이 차단되어 있습니다. 브라우저 사이트 설정에서 권한을 허용해 주세요.`,
    };
  }

  const text =
    kind === "microphone"
      ? "현재 브라우저는 마이크 권한 요청을 지원하지 않습니다."
      : "현재 브라우저는 알림 권한 요청을 지원하지 않습니다.";
  return {
    text,
    speechText: text,
  };
}

function buildRelatedVideoTitle(video: ChatRelatedVideo) {
  return video.title.replace(/\s+/g, " ").trim() || "추천 영상";
}

function buildRelatedVideoCommandActions(
  hasPlayableVideo: boolean,
): ChatAction[] {
  const actions: ChatAction[] = [];

  if (hasPlayableVideo) {
    actions.push({
      kind: "follow-up-intent",
      label: "첫번째 영상 틀어줘",
      inputText: "첫번째 영상 틀어줘",
    });
  }

  actions.push(
    {
      kind: "follow-up-intent",
      label: "영상 닫기",
      inputText: "영상 닫아줘",
    },
    {
      kind: "follow-up-intent",
      label: "챗봇 닫기",
      inputText: "챗봇 닫아줘",
    },
  );

  return actions;
}

export function useChatbotIntentRunner(options: UseChatbotIntentRunnerOptions) {
  const runIntent = (
    intent: ChatIntent,
    traceId: string,
    runOptions?: RunIntentOptions,
  ): Promise<ChatbotRunResult> => {
    if (intent.type === "ISSUE_QA") {
      return runIssueQaIntent(options, intent, traceId);
    }

    if (intent.type === "WEATHER_QA") {
      return runWeatherQaIntent(options, intent, traceId);
    }

    if (intent.type === "GENERAL_QA") {
      return runGeneralQaIntent(options, intent, traceId);
    }

    if (
      intent.type === "UNKNOWN" &&
      shouldEscalateUnknownToWeatherQa(intent.rawInput)
    ) {
      return runWeatherQaIntent(
        options,
        {
          type: "WEATHER_QA",
          rawInput: intent.rawInput,
          comparisonLocationName: null,
        },
        traceId,
      );
    }

    if (intent.type === "WEATHER" && !intent.needsLocation) {
      return runWeatherIntent(options, intent, traceId);
    }

    return runNonWeatherIntent(intent, traceId, runOptions);
  };

  const runNonWeatherIntent = async (
    intent: ChatIntent,
    traceId: string,
    runOptions?: RunIntentOptions,
  ): Promise<ChatbotRunResult> => {
    const infoModalRequest = resolveChatbotInfoModalRequest(intent);
    let botReply: ChatbotReply;
    let handled = false;
    let resetMessagesBeforeAppend = false;

    if (!runOptions?.skipConfirmation) {
      const confirmationDraft = getConfirmationDraftForIntent(intent, {
        activeModal: options.activeModal,
        infoModal: options.infoModal,
        isLoggedIn: options.isLoggedIn,
        rightPanel: options.rightPanel,
        speechAnswerEnabled: options.speechAnswerEnabled,
        voiceModeEnabled: options.voiceModeEnabled,
      });

      if (confirmationDraft) {
        const pending = createPendingConfirmation(intent, confirmationDraft);
        options.setPendingConfirmation(pending);

        return {
          botReply: buildConfirmationReply(pending),
          handled: false,
        };
      }
    }

    const isCountryIssueIntent =
      intent.type === "COUNTRY_ISSUE_DETAIL" ||
      intent.type === "COUNTRY_ISSUE_LIST";
    const shouldCloseWeatherModal =
      options.infoModal.open &&
      options.infoModal.type === "weather" &&
      isCountryIssueIntent &&
      intent.country !== null;

    if (shouldCloseWeatherModal) {
      options.closeInfoModal();
    }

    if (intent.type === "CLOSE_MODAL") {
      const hasInfoModalOpen = options.infoModal.open;
      const hasActiveModalOpen = options.activeModal !== "none";
      const hasRightPanelOpen =
        options.rightPanel.open ||
        options.rightPanel.issueId !== null ||
        options.rightPanel.subIssueId !== null;

      if (hasInfoModalOpen) {
        options.closeInfoModal();
      }

      if (hasActiveModalOpen) {
        options.closeModal();
      }

      if (hasRightPanelOpen) {
        options.closeRightPanel();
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
      if (handled) {
        options.rememberExecutedAction("CLOSE_ACTIVE_SURFACE");
      }
    } else if (intent.type === "CLOSE_CHATBOT_PANEL") {
      options.closeChatbotPanel();
      botReply = {
        text: "도우미 창을 닫았습니다.",
        speechText: "도우미 창을 닫았습니다.",
      };
      handled = true;
      options.rememberExecutedAction("CLOSE_CHATBOT_PANEL");
    } else if (intent.type === "MINIMIZE_CHATBOT_PANEL") {
      options.minimizeChatbotPanel();
      botReply = {
        text: "도우미 창을 아이콘으로 접었습니다.",
        speechText: "도우미 창을 아이콘으로 접었습니다.",
      };
      handled = true;
      options.rememberExecutedAction("MINIMIZE_CHATBOT_PANEL");
    } else if (intent.type === "LOGOUT") {
      if (!options.isLoggedIn) {
        botReply = {
          text: "현재 로그인 상태가 아닙니다.",
          speechText: "현재 로그인 상태가 아닙니다.",
        };
      } else {
        try {
          await fetch(`${API_BASE_URL}/api/auth/logout`, {
            method: "POST",
            credentials: "include",
          });
        } finally {
          options.logout();
          options.closeModal();
        }

        botReply = {
          text: "로그아웃했습니다.",
          speechText: "로그아웃했습니다.",
        };
        handled = true;
        options.rememberExecutedAction("LOGOUT");
      }
    } else if (intent.type === "DISABLE_VOICE_MODE") {
      if (!options.voiceModeEnabled) {
        botReply = {
          text: "음성모드는 이미 꺼져 있습니다.",
          speechText: "음성모드는 이미 꺼져 있습니다.",
        };
      } else {
        options.setVoiceModeEnabled(false);
        botReply = {
          text: "음성모드를 껐습니다.",
          speechText: "음성모드를 껐습니다.",
        };
        handled = true;
        options.rememberExecutedAction("DISABLE_VOICE_MODE");
      }
    } else if (intent.type === "ENABLE_VOICE_MODE") {
      if (options.voiceModeEnabled) {
        botReply = {
          text: "음성모드는 이미 켜져 있습니다.",
          speechText: "음성모드는 이미 켜져 있습니다.",
        };
      } else {
        options.setVoiceModeEnabled(true);
        botReply = {
          text: "음성모드를 켰습니다.",
          speechText: "음성모드를 켰습니다.",
        };
        handled = true;
        options.rememberExecutedAction("ENABLE_VOICE_MODE");
      }
    } else if (intent.type === "ENABLE_SPEECH_ANSWER") {
      if (options.speechAnswerEnabled) {
        botReply = {
          text: "음성답변은 이미 켜져 있습니다.",
          speechText: "음성답변은 이미 켜져 있습니다.",
        };
      } else {
        options.setSpeechAnswerEnabled(true);
        botReply = {
          text: "음성답변을 켰습니다.",
          speechText: "음성답변을 켰습니다.",
        };
        handled = true;
        options.rememberExecutedAction("ENABLE_SPEECH_ANSWER");
      }
    } else if (intent.type === "DISABLE_SPEECH_ANSWER") {
      if (!options.speechAnswerEnabled) {
        botReply = {
          text: "음성답변은 이미 꺼져 있습니다.",
          speechText: "음성답변은 이미 꺼져 있습니다.",
        };
      } else {
        options.setSpeechAnswerEnabled(false);
        botReply = {
          text: "음성답변을 껐습니다.",
          speechText: "음성답변을 껐습니다.",
        };
        handled = true;
        options.rememberExecutedAction("DISABLE_SPEECH_ANSWER");
      }
    } else if (intent.type === "REQUEST_MICROPHONE_PERMISSION") {
      const result = await options.requestMicrophonePermission();
      botReply = buildPermissionReply("microphone", result);
      handled = true;
      options.rememberExecutedAction("REQUEST_MICROPHONE_PERMISSION", {
        result,
      });
    } else if (intent.type === "REQUEST_NOTIFICATION_PERMISSION") {
      const result = await options.requestNotificationPermission();
      botReply = buildPermissionReply("notification", result);
      handled = true;
      options.rememberExecutedAction("REQUEST_NOTIFICATION_PERMISSION", {
        result,
      });
    } else if (intent.type === "READ_TEXT_ALOUD") {
      if (!options.speechAnswerEnabled) {
        options.setSpeechAnswerEnabled(true);
      }
      botReply = buildModalReply(intent);
      handled = true;
      options.rememberExecutedAction("READ_TEXT_ALOUD", {
        enabledSpeechAnswer: !options.speechAnswerEnabled,
      });
    } else if (intent.type === "CLEAR_CHAT_MESSAGES") {
      botReply = {
        text: "채팅 기록을 지웠습니다.",
        speechText: "채팅 기록을 지웠습니다.",
      };
      handled = true;
      resetMessagesBeforeAppend = true;
      options.rememberExecutedAction("CLEAR_CHAT_MESSAGES");
    } else if (intent.type === "SHOW_RELATED_VIDEO_LIST") {
      const videoGroup = options.getLatestRelatedVideoGroup();
      const videos = videoGroup?.videos ?? [];

      if (!videoGroup || videos.length === 0) {
        botReply = {
          text: "아직 보여드릴 추천 영상이 없습니다. 먼저 이슈에 대해 질문하면 관련 영상을 찾아드릴게요.",
          speechText:
            "아직 보여드릴 추천 영상이 없습니다. 먼저 이슈에 대해 질문해 주세요.",
        };
      } else {
        options.requestRelatedVideoPlayback({
          messageId: videoGroup.messageId,
          mode: "list",
        });
        const listCount = Math.min(10, videos.length);
        botReply = {
          text: `관련도순으로 추천 영상 ${listCount}개를 오른쪽 패널에 열었습니다.\n\n닫을 때는 "영상 닫아줘"라고 말하면 됩니다.`,
          speechText: `관련도순으로 추천 영상 ${listCount}개를 보여드릴게요.`,
          actions: buildRelatedVideoCommandActions(videos.length > 0),
        };
        options.rememberExecutedAction("SHOW_RELATED_VIDEO_LIST", {
          messageId: videoGroup.messageId,
          videoCount: videos.length,
        });
      }
      handled = true;
    } else if (intent.type === "PLAY_RELATED_VIDEO") {
      if (intent.playbackMode === "close-modal") {
        options.requestRelatedVideoPlayback({
          mode: "close-modal",
        });
        botReply = {
          text: "확대 영상을 닫고 원래 화면으로 돌아갑니다.",
          speechText: "확대 영상을 닫습니다.",
        };
        handled = true;
        options.rememberExecutedAction("CLOSE_RELATED_VIDEO_MODAL");
      } else {
        const videoGroup = options.getLatestRelatedVideoGroup();
        const videos = videoGroup?.videos ?? [];

        if (!videoGroup || videos.length === 0) {
          botReply = {
            text: "아직 재생할 수 있는 추천 영상이 없습니다. 먼저 이슈에 대해 질문하면 관련 영상을 찾아드릴게요.",
            speechText:
              "아직 재생할 수 있는 추천 영상이 없습니다. 먼저 이슈에 대해 질문해 주세요.",
          };
          handled = true;
        } else {
          const requestedVideoNumber = intent.videoNumber ?? 1;
          const selectedVideo = videos[requestedVideoNumber - 1] ?? null;

          if (
            requestedVideoNumber < 1 ||
            requestedVideoNumber > videos.length ||
            !selectedVideo
          ) {
            botReply = {
              text: `현재 재생할 수 있는 추천 영상은 ${videos.length}개입니다. ${videos.length === 1 ? '"영상 틀어줘"' : `"1번 영상 틀어줘"부터 "${videos.length}번 영상 틀어줘"`}처럼 말해 주세요.`,
              speechText: `현재 재생할 수 있는 추천 영상은 ${videos.length}개입니다. 가능한 영상 번호로 다시 말해 주세요.`,
              actions: buildRelatedVideoCommandActions(videos.length > 0),
            };
            handled = true;
          } else {
            options.requestRelatedVideoPlayback({
              messageId: videoGroup.messageId,
              mode: "modal",
              videoId: selectedVideo.videoId,
            });
            botReply = {
              text:
                videos.length === 1
                  ? `"${buildRelatedVideoTitle(selectedVideo)}" 영상을 확대해서 재생합니다.\n\n닫을 때는 "영상 닫아줘"라고 말하면 됩니다.`
                  : `${videos.length}개 추천 영상 중 ${requestedVideoNumber}번 "${buildRelatedVideoTitle(selectedVideo)}" 영상을 확대해서 재생합니다.\n\n닫을 때는 "영상 닫아줘"라고 말하면 됩니다.`,
              speechText:
                videos.length === 1
                  ? "추천 영상을 확대해서 재생합니다."
                  : `${requestedVideoNumber}번 추천 영상을 확대해서 재생합니다.`,
              actions: buildRelatedVideoCommandActions(videos.length > 0),
            };
            handled = true;
            options.rememberExecutedAction("PLAY_RELATED_VIDEO", {
              messageId: videoGroup.messageId,
              mode: "modal",
              videoId: selectedVideo.videoId,
              videoNumber: requestedVideoNumber,
              videoCount: videos.length,
            });
          }
        }
      }
    } else if (intent.type === "MAP_VIEW") {
      options.requestMapDisplayMode("map");
      botReply = {
        text: "현재 지구본 중심 기준으로 Google 지도 화면으로 전환했습니다.",
        speechText:
          "현재 지구본 중심 기준으로 Google 지도 화면으로 전환했습니다.",
      };
      handled = true;
      options.rememberExecutedAction("SWITCH_MAP_DISPLAY_MODE", {
        mode: "map",
      });
    } else if (intent.type === "GLOBE_VIEW") {
      options.requestMapDisplayMode("globe");
      botReply = {
        text: "3D 지구본 화면으로 전환했습니다.",
        speechText: "3D 지구본 화면으로 전환했습니다.",
      };
      handled = true;
      options.rememberExecutedAction("SWITCH_MAP_DISPLAY_MODE", {
        mode: "globe",
      });
    } else if (intent.type === "RESET_GLOBE_VIEW") {
      options.requestGlobeReset();
      botReply = {
        text: "지구본 화면을 초기 위치로 되돌렸습니다.",
        speechText: "지구본 화면을 초기 위치로 되돌렸습니다.",
      };
      handled = true;
      options.rememberExecutedAction("RESET_GLOBE_VIEW");
    } else if (intent.type === "CURRENT_TIME_VIEW") {
      options.requestCurrentTimeFocus();
      botReply = {
        text: "시간 선택을 현재 시간으로 맞췄습니다.",
        speechText: "시간 선택을 현재 시간으로 맞췄습니다.",
      };
      handled = true;
      options.rememberExecutedAction("CURRENT_TIME_VIEW");
    } else if (intent.type === "SCREEN_CONTEXT") {
      botReply = buildScreenContextReply(options);
      handled = true;
      options.rememberExecutedAction("EXPLAIN_CURRENT_SCREEN");
    } else if (intent.type === "COUNTRY_ISSUE_DETAIL") {
      if (!intent.country) {
        botReply =
          intent.unsupportedCountryNames.length > 0
            ? buildUnsupportedCountryReply(
                intent.unsupportedCountryNames,
                intent.candidateCountries,
                Array.from(options.countryCatalogById.values()),
                intent.dateText,
              )
            : intent.candidateCountries.length >= 2
              ? buildCountryAmbiguityReply(
                  intent.candidateCountries,
                  intent.dateText,
                  intent.issueNumber,
                )
              : buildCountrySelectionReply();
      } else {
        const dateRequest = resolveCountryIssueDateRequest(
          intent.rawInput,
          intent.dateText,
        );
        if (dateRequest) {
          botReply =
            dateRequest.kind === "future"
              ? buildFutureCountryIssueReply(intent.country, dateRequest)
              : await buildDatedCountryIssueDetailReply(intent, dateRequest);
          handled = true;
          options.rememberExecutedAction(
            dateRequest.kind === "future"
              ? "REJECT_FUTURE_COUNTRY_ISSUES"
              : "SHOW_COUNTRY_ISSUES_AS_OF",
            {
              countryId: intent.country.countryId,
              asOf: dateRequest.kind === "past" ? dateRequest.asOf : null,
            },
          );
        } else {
          const currentCountry = await loadCurrentCountryIssueCatalog(
            intent.country,
            options.selectedDateTimeIso,
          );
          const currentIssue = resolveCurrentCountryIssue(
            intent,
            currentCountry,
          );
          const currentIssueNumber = currentIssue
            ? currentCountry.issues.findIndex(
                (issue) => issue.id === currentIssue.id,
              ) + 1
            : null;

          if (currentIssue && currentIssueNumber) {
            options.requestIssueFocus({
              countryId: currentCountry.countryId,
              issueId: currentIssue.id,
              openSubIssueList: true,
            });
            options.setActiveCountryId(currentCountry.countryId);
            botReply = buildIssueOpenReply(
              currentCountry,
              currentIssue,
              currentIssueNumber,
            );
            handled = true;
            options.rememberExecutedAction("OPEN_ISSUE_DETAIL", {
              countryId: currentCountry.countryId,
              issueId: currentIssue.id,
            });
          } else if (intent.referenceType === "number" && intent.issueNumber) {
            options.requestCountryFocus({
              countryId: currentCountry.countryId,
            });
            options.setActiveCountryId(currentCountry.countryId);
            botReply = buildIssueNumberOutOfRangeReply(
              currentCountry,
              intent.issueNumber,
            );
            handled = true;
            options.rememberExecutedAction("OPEN_COUNTRY_ISSUES", {
              countryId: currentCountry.countryId,
              requestedIssueNumber: intent.issueNumber,
            });
          } else {
            options.requestCountryFocus({
              countryId: currentCountry.countryId,
            });
            options.setActiveCountryId(currentCountry.countryId);
            botReply = buildIssueNotFoundReply(currentCountry);
            handled = true;
            options.rememberExecutedAction("OPEN_COUNTRY_ISSUES", {
              countryId: currentCountry.countryId,
            });
          }
        }
      }
    } else if (intent.type === "COUNTRY_ISSUE_LIST") {
      if (!intent.country) {
        botReply =
          intent.unsupportedCountryNames.length > 0
            ? buildUnsupportedCountryReply(
                intent.unsupportedCountryNames,
                intent.candidateCountries,
                Array.from(options.countryCatalogById.values()),
                intent.dateText,
              )
            : intent.candidateCountries.length >= 2
              ? buildCountryAmbiguityReply(
                  intent.candidateCountries,
                  intent.dateText,
                  null,
                )
              : buildCountrySelectionReply();
      } else {
        const dateRequest = resolveCountryIssueDateRequest(
          intent.rawInput,
          intent.dateText,
        );
        if (dateRequest) {
          botReply =
            dateRequest.kind === "future"
              ? buildFutureCountryIssueReply(intent.country, dateRequest)
              : await buildDatedCountryIssueListReply(
                  intent.country,
                  dateRequest,
                );
          options.rememberExecutedAction(
            dateRequest.kind === "future"
              ? "REJECT_FUTURE_COUNTRY_ISSUES"
              : "SHOW_COUNTRY_ISSUES_AS_OF",
            {
              countryId: intent.country.countryId,
              asOf: dateRequest.kind === "past" ? dateRequest.asOf : null,
            },
          );
        } else {
          const currentCountry = await loadCurrentCountryIssueCatalog(
            intent.country,
            options.selectedDateTimeIso,
          );
          options.requestCountryFocus({
            countryId: currentCountry.countryId,
          });
          options.setActiveCountryId(currentCountry.countryId);
          botReply = {
            text: formatIssueList(
              currentCountry.countryName,
              currentCountry.issues,
            ),
            speechText: `${currentCountry.countryName}의 주요 이슈를 화면에 열었습니다.`,
          };
          options.rememberExecutedAction("OPEN_COUNTRY_ISSUES", {
            countryId: currentCountry.countryId,
          });
        }
        handled = true;
      }
    } else if (intent.type === "SUB_ISSUE_LIST") {
      if (!intent.country) {
        botReply = buildCountrySelectionReply();
      } else if (!intent.issue) {
        botReply = {
          text: "현재 열린 이슈가 없습니다. 먼저 하위 이슈를 볼 이슈를 선택해 주세요.",
          speechText:
            "현재 열린 이슈가 없습니다. 먼저 하위 이슈를 볼 이슈를 선택해 주세요.",
        };
      } else {
        const firstSubIssue = intent.issue.subIssues[0] ?? null;

        if (firstSubIssue) {
          options.requestSubIssueFocus({
            countryId: intent.country.countryId,
            issueId: intent.issue.id,
            subIssueId: firstSubIssue.id,
          });
          options.openSubIssueRightPanel({
            countryId: intent.country.countryId,
            issueId: intent.issue.id,
            subIssueId: firstSubIssue.id,
          });
        } else {
          options.requestIssueFocus({
            countryId: intent.country.countryId,
            issueId: intent.issue.id,
          });
        }
        options.setActiveCountryId(intent.country.countryId);
        botReply = buildSubIssueListReply(intent.country, intent.issue);
        handled = true;
        options.rememberExecutedAction("OPEN_SUB_ISSUE_LIST", {
          countryId: intent.country.countryId,
          issueId: intent.issue.id,
          defaultSubIssueId: firstSubIssue?.id ?? null,
        });
      }
    } else if (intent.type === "SUB_ISSUE_DETAIL") {
      if (!intent.country) {
        botReply = buildCountrySelectionReply();
      } else if (!intent.issue) {
        botReply = {
          text: "현재 열린 이슈가 없습니다. 먼저 하위 이슈를 볼 이슈를 선택해 주세요.",
          speechText:
            "현재 열린 이슈가 없습니다. 먼저 하위 이슈를 볼 이슈를 선택해 주세요.",
        };
      } else if (
        intent.referenceType === "number" &&
        intent.subIssueNumber &&
        !intent.subIssue
      ) {
        botReply = buildSubIssueNumberOutOfRangeReply(
          intent.issue,
          intent.subIssueNumber,
        );
        handled = true;
        options.rememberExecutedAction("REJECT_OUT_OF_RANGE_SUB_ISSUE", {
          countryId: intent.country.countryId,
          issueId: intent.issue.id,
          requestedSubIssueNumber: intent.subIssueNumber,
        });
      } else if (!intent.subIssue || !intent.subIssueNumber) {
        botReply = {
          text: `말씀하신 하위 이슈를 찾지 못했습니다.\n\n화면의 하위 이슈 목록에서 가능한 항목을 선택해 주세요.`,
          speechText:
            "말씀하신 하위 이슈를 찾지 못했습니다. 화면의 하위 이슈 목록에서 다시 선택해 주세요.",
        };
      } else {
        const shouldSwitchSubIssueInPlace =
          options.rightPanel.countryId === intent.country.countryId &&
          options.rightPanel.issueId === intent.issue.id &&
          options.rightPanel.mode === "subissue";

        if (!shouldSwitchSubIssueInPlace) {
          options.requestSubIssueFocus({
            countryId: intent.country.countryId,
            issueId: intent.issue.id,
            subIssueId: intent.subIssue.id,
          });
        }
        options.openSubIssueRightPanel({
          countryId: intent.country.countryId,
          issueId: intent.issue.id,
          subIssueId: intent.subIssue.id,
        });
        options.setActiveCountryId(intent.country.countryId);
        botReply = buildSubIssueOpenReply(
          intent.country,
          intent.issue,
          intent.subIssue,
          intent.subIssueNumber,
        );
        handled = true;
        options.rememberExecutedAction("OPEN_SUB_ISSUE_DETAIL", {
          countryId: intent.country.countryId,
          issueId: intent.issue.id,
          subIssueId: intent.subIssue.id,
        });
      }
    } else if (intent.type === "SUB_ISSUE_BACK") {
      if (!intent.country || !intent.issue) {
        botReply = {
          text: "현재 돌아갈 이슈 화면을 찾지 못했습니다.",
          speechText: "현재 돌아갈 이슈 화면을 찾지 못했습니다.",
        };
      } else {
        options.requestIssueFocus({
          countryId: intent.country.countryId,
          issueId: intent.issue.id,
        });
        options.setActiveCountryId(intent.country.countryId);
        botReply = {
          text: `"${intent.issue.title}" 하위 이슈에서 나와 이슈 화면으로 돌아왔습니다.`,
          speechText: `${intent.issue.title} 이슈 화면으로 돌아왔습니다.`,
        };
        handled = true;
        options.rememberExecutedAction("BACK_FROM_SUB_ISSUE", {
          countryId: intent.country.countryId,
          issueId: intent.issue.id,
        });
      }
    } else if (intent.type === "PERSONAL_ISSUE") {
      botReply = await buildPersonalizedIssueReadingReply(
        buildModalReply(intent),
        options.isLoggedIn,
        traceId,
        options.logChatbotTiming,
      );
      handled = true;
    } else {
      botReply = buildModalReply(intent);
      handled =
        intent.type === "GREETING" ||
        intent.type === "BOT_IDENTITY" ||
        intent.type === "BOT_STATUS" ||
        intent.type === "CAPABILITY_HELP" ||
        intent.type === "THANKS" ||
        intent.type === "DINNER_MENU" ||
        (intent.type === "WEATHER" && !intent.needsLocation);
    }

    if (infoModalRequest) {
      options.openInfoModal(infoModalRequest.type, infoModalRequest.payload);
      options.rememberExecutedAction("OPEN_INFO_MODAL", {
        type: infoModalRequest.type,
      });
    }

    options.rememberIntentContext(intent);

    return {
      botReply,
      forceSpeech:
        intent.type === "ENABLE_SPEECH_ANSWER" ||
        intent.type === "READ_TEXT_ALOUD",
      handled,
      resetMessagesBeforeAppend,
    };
  };

  return {
    runIntent,
  };
}
