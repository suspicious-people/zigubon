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
} from "@/features/main/components/chatbot/chatbot.logic";
import {
  buildConfirmationReply,
  createPendingConfirmation,
  getConfirmationDraftForIntent,
  type PendingChatbotConfirmation,
} from "@/features/main/components/chatbot/chatbot.confirmation";
import type {
  ChatIntent,
  CountryCatalogItem,
} from "@/features/main/components/chatbot/chatbot.intent.types";
import type { ChatbotRecentWeatherContext } from "@/features/main/components/chatbot/chatbot.context";
import { resolveChatbotInfoModalRequest } from "@/features/main/components/chatbot/chatbot.modal";
import {
  answerGeneralQuestion,
  answerIssueQuestion,
  answerWeatherQuestion,
} from "@/features/main/components/chatbot/chatbot.qa.api";
import {
  getChatbotCountryIssueFeed,
  type ChatbotCountryIssueFeed,
  type ChatbotIssueFeedItem,
} from "@/features/main/components/chatbot/chatbot.issue-feed.api";
import type {
  ChatbotReply,
  ChatbotRunResult,
} from "@/features/main/components/chatbot/chatbot.types";
import {
  buildWeatherClarifyActions,
  formatWeatherLocationLabel,
  buildWeatherModalPayload,
  isCurrentLocationReference,
  resolveRepresentativeWeatherLocation,
} from "@/features/main/components/chatbot/chatbot.weather-ui";
import { buildWeatherLookupSpeechText } from "@/features/main/components/chatbot/chatbot.speech";
import {
  getTodayWeather,
  getWeatherSpeechSummary,
  resolveWeatherLocation,
  searchWeatherLocations,
} from "@/features/weather/service";
import type { WeatherLocation, WeatherToday } from "@/features/weather/types";
import { API_BASE_URL } from "@/lib/constants";
import type {
  ActiveModal,
  InfoModalState,
  InfoModalType,
  MapViewContext,
  PendingCountryFocus,
  PendingIssueFocus,
  PendingMapLocationFocus,
  PendingSubIssueFocus,
  RightPanelState,
} from "@/store/ui-store";
import type { InfoModalPayload } from "@/store/ui-store";

type ChatbotTimingLogger = (
  traceId: string,
  stage: string,
  details?: Record<string, string | number | boolean | null | undefined>,
) => void;

type UseChatbotIntentRunnerOptions = {
  activeModal: ActiveModal;
  closeInfoModal: () => void;
  closeModal: () => void;
  closeRightPanel: () => void;
  countryCatalogById: Map<string, CountryCatalogItem>;
  infoModal: InfoModalState;
  isLoggedIn: boolean;
  logChatbotTiming: ChatbotTimingLogger;
  logout: () => void;
  mapViewContext: MapViewContext;
  openInfoModal: (type: InfoModalType, payload?: InfoModalPayload) => void;
  lastWeather: ChatbotRecentWeatherContext | null;
  recentWeatherHistory: ChatbotRecentWeatherContext[];
  rememberExecutedAction: (
    actionId: string,
    params?: Record<string, unknown>,
  ) => void;
  rememberWeatherContext: (context: ChatbotRecentWeatherContext) => void;
  rememberIntentContext: (intent: ChatIntent) => void;
  requestMapDisplayMode: (mode: "map" | "globe") => void;
  requestCountryFocus: (payload: PendingCountryFocus) => void;
  requestIssueFocus: (payload: PendingIssueFocus) => void;
  requestMapLocationFocus: (payload: PendingMapLocationFocus) => void;
  requestSubIssueFocus: (payload: PendingSubIssueFocus) => void;
  rightPanel: RightPanelState;
  setActiveCountryId: (countryId: string) => void;
  setPendingConfirmation: (pending: PendingChatbotConfirmation) => void;
  setVoiceModeEnabled: (enabled: boolean) => void;
  voiceModeEnabled: boolean;
};

type RunIntentOptions = {
  skipConfirmation?: boolean;
};

export function useChatbotIntentRunner(options: UseChatbotIntentRunnerOptions) {
  const runIntent = (
    intent: ChatIntent,
    traceId: string,
    runOptions?: RunIntentOptions,
  ): Promise<ChatbotRunResult> => {
    if (intent.type === "ISSUE_QA") {
      return handleIssueQaIntent(intent, traceId);
    }

    if (intent.type === "WEATHER_QA") {
      return handleWeatherQaIntent(intent, traceId);
    }

    if (intent.type === "GENERAL_QA") {
      return handleGeneralQaIntent(intent, traceId);
    }

    if (
      intent.type === "UNKNOWN" &&
      shouldEscalateUnknownToWeatherQa(intent.rawInput)
    ) {
      return handleWeatherQaIntent(
        {
          type: "WEATHER_QA",
          rawInput: intent.rawInput,
          comparisonLocationName: null,
        },
        traceId,
      );
    }

    if (intent.type === "WEATHER" && !intent.needsLocation) {
      return handleWeatherIntent(intent, traceId);
    }

    return runNonWeatherIntent(intent, runOptions);
  };

  const runNonWeatherIntent = async (
    intent: ChatIntent,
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
    } else if (intent.type === "CLEAR_CHAT_MESSAGES") {
      botReply = {
        text: "채팅 기록을 지웠습니다.",
        speechText: "채팅 기록을 지웠습니다.",
      };
      handled = true;
      resetMessagesBeforeAppend = true;
      options.rememberExecutedAction("CLEAR_CHAT_MESSAGES");
    } else if (intent.type === "MAP_VIEW") {
      options.requestMapDisplayMode("map");
      botReply = {
        text: "Google 지도 화면으로 전환했습니다.",
        speechText: "Google 지도 화면으로 전환했습니다.",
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
        } else if (intent.issue && intent.issueNumber) {
          options.requestIssueFocus({
            countryId: intent.country.countryId,
            issueId: intent.issue.id,
          });
          options.setActiveCountryId(intent.country.countryId);
          botReply = buildIssueOpenReply(
            intent.country,
            intent.issue,
            intent.issueNumber,
          );
          handled = true;
          options.rememberExecutedAction("OPEN_ISSUE_DETAIL", {
            countryId: intent.country.countryId,
            issueId: intent.issue.id,
          });
        } else if (intent.referenceType === "number" && intent.issueNumber) {
          options.requestCountryFocus({
            countryId: intent.country.countryId,
          });
          options.setActiveCountryId(intent.country.countryId);
          botReply = buildIssueNumberOutOfRangeReply(
            intent.country,
            intent.issueNumber,
          );
          handled = true;
          options.rememberExecutedAction("OPEN_COUNTRY_ISSUES", {
            countryId: intent.country.countryId,
            requestedIssueNumber: intent.issueNumber,
          });
        } else {
          options.requestCountryFocus({
            countryId: intent.country.countryId,
          });
          options.setActiveCountryId(intent.country.countryId);
          botReply = buildIssueNotFoundReply(intent.country);
          handled = true;
          options.rememberExecutedAction("OPEN_COUNTRY_ISSUES", {
            countryId: intent.country.countryId,
          });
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
          options.requestCountryFocus({
            countryId: intent.country.countryId,
          });
          options.setActiveCountryId(intent.country.countryId);
          botReply = {
            text: formatIssueList(
              intent.country.countryName,
              intent.country.issues,
            ),
            speechText: `${intent.country.countryName}의 주요 이슈를 화면에 열었습니다.`,
          };
          options.rememberExecutedAction("OPEN_COUNTRY_ISSUES", {
            countryId: intent.country.countryId,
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
        options.requestIssueFocus({
          countryId: intent.country.countryId,
          issueId: intent.issue.id,
        });
        options.setActiveCountryId(intent.country.countryId);
        botReply = buildSubIssueListReply(intent.country, intent.issue);
        handled = true;
        options.rememberExecutedAction("OPEN_SUB_ISSUE_LIST", {
          countryId: intent.country.countryId,
          issueId: intent.issue.id,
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
        options.requestIssueFocus({
          countryId: intent.country.countryId,
          issueId: intent.issue.id,
        });
        options.setActiveCountryId(intent.country.countryId);
        botReply = buildSubIssueNumberOutOfRangeReply(
          intent.issue,
          intent.subIssueNumber,
        );
        handled = true;
        options.rememberExecutedAction("OPEN_SUB_ISSUE_LIST", {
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
        options.requestSubIssueFocus({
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
    } else {
      botReply = buildModalReply(intent);
      handled =
        intent.type === "GREETING" ||
        intent.type === "PERSONAL_ISSUE" ||
        intent.type === "WORLD_TOP_ISSUE" ||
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
      handled,
      resetMessagesBeforeAppend,
    };
  };

  const handleIssueQaIntent = async (
    intent: Extract<ChatIntent, { type: "ISSUE_QA" }>,
    traceId: string,
  ): Promise<ChatbotRunResult> => {
    if (!intent.country || !intent.issue) {
      return {
        handled: false,
        botReply: {
          text: '어떤 이슈에 대해 궁금한가요? 먼저 화면에서 이슈를 선택하거나, 예를 들어 "미국 국채 수급 불안 배경이 뭐야?"처럼 이슈 이름을 함께 알려주세요.',
          speechText:
            "어떤 이슈에 대해 궁금한가요? 먼저 이슈를 선택하거나 이슈 이름을 함께 알려주세요.",
        },
      };
    }

    try {
      const startedAt = performance.now();
      const response = await answerIssueQuestion({
        countryCode: intent.country.countryId,
        issueId: intent.issue.id,
        issueTitle: intent.issue.title,
        subIssueId: intent.subIssue?.id ?? null,
        subIssueTitle: intent.subIssue?.title ?? null,
        question: intent.rawInput,
      });
      options.logChatbotTiming(traceId, "issue_qa_done", {
        elapsed_ms: (performance.now() - startedAt).toFixed(1),
        success: response.success,
        has_data: Boolean(response.data?.answer),
      });

      if (!response.success || !response.data?.answer) {
        return {
          handled: false,
          botReply: buildIssueQaFallbackReply(intent),
        };
      }

      options.rememberIntentContext(intent);

      return {
        handled: true,
        botReply: {
          text: response.data.answer,
          speechText: buildIssueQaSpeechText(response.data.answer),
        },
      };
    } catch {
      options.logChatbotTiming(traceId, "issue_qa_failed", {
        country: intent.country.countryId,
        issue_id: intent.issue.id,
      });

      return {
        handled: false,
        botReply: buildIssueQaFallbackReply(intent),
      };
    }
  };

  const handleWeatherQaIntent = async (
    intent: Extract<ChatIntent, { type: "WEATHER_QA" }>,
    traceId: string,
  ): Promise<ChatbotRunResult> => {
    if (isCurrentWeatherQaQuestion(intent.rawInput)) {
      const mapLocation = resolveMapWeatherLocation(options.mapViewContext);
      if (mapLocation) {
        try {
          const weather = await loadTodayWeatherForLocation(
            mapLocation,
            mapLocation.name,
          );
          const payload = buildWeatherModalPayload(mapLocation);
          options.rememberWeatherContext({
            locationName: formatWeatherTodayLocation(weather),
            query: payload.weatherLocationName ?? null,
            location: mapLocation,
            summaryText: null,
            viewedAt: new Date().toISOString(),
          });
          const botReply = await buildWeatherQaReply({
            question: intent.rawInput,
            traceId,
            weather,
          });
          options.rememberIntentContext(intent);
          return {
            handled: true,
            botReply,
          };
        } catch {
          options.logChatbotTiming(
            traceId,
            "weather_qa_current_location_failed",
          );
        }
      }

      if (!options.lastWeather) {
        return {
          handled: false,
          botReply: {
            text: "여기 날씨에 대해 설명하려면 현재 지도 위치가 필요합니다. 먼저 장소를 검색하거나 지도를 원하는 위치로 이동해 주세요.",
            speechText:
              "여기 날씨에 대해 설명하려면 현재 지도 위치가 필요합니다. 먼저 장소를 검색하거나 지도를 이동해 주세요.",
          },
        };
      }
    }

    const targetLocationName = intent.comparisonLocationName?.trim() || null;
    if (targetLocationName) {
      try {
        const resolvedResponse =
          await resolveWeatherLocation(targetLocationName);
        if (resolvedResponse.success && resolvedResponse.data) {
          const weather = await loadTodayWeatherForLocation(
            resolvedResponse.data,
            targetLocationName,
          );
          options.rememberWeatherContext({
            locationName: formatWeatherTodayLocation(weather),
            query: targetLocationName,
            location: resolvedResponse.data,
            summaryText: null,
            viewedAt: new Date().toISOString(),
          });
          const botReply = await buildWeatherQaReply({
            question: intent.rawInput,
            traceId,
            weather,
          });
          options.rememberIntentContext(intent);
          return {
            handled: true,
            botReply,
          };
        }
      } catch {
        options.logChatbotTiming(traceId, "weather_qa_location_failed", {
          location: targetLocationName,
        });
      }
    }

    if (!isContextDependentWeatherQa(intent.rawInput)) {
      try {
        const botReply = await buildWeatherQaReply({
          question: intent.rawInput,
          traceId,
        });
        options.rememberIntentContext(intent);
        return {
          handled: true,
          botReply,
        };
      } catch {
        options.logChatbotTiming(traceId, "weather_qa_general_failed");
      }
    }

    if (!options.lastWeather) {
      return {
        handled: false,
        botReply: {
          text: '최근에 조회한 날씨가 아직 없습니다. 먼저 "서울 날씨 어때?"처럼 지역 날씨를 확인한 뒤 이어서 질문해 주세요.',
          speechText:
            "최근에 조회한 날씨가 아직 없습니다. 먼저 지역 날씨를 확인한 뒤 이어서 질문해 주세요.",
        },
      };
    }

    try {
      const weather = await loadTodayWeatherForContext(options.lastWeather);
      const botReply = await buildWeatherQaReply({
        question: intent.rawInput,
        traceId,
        weather,
      });
      options.rememberIntentContext(intent);
      return {
        handled: true,
        botReply,
      };
    } catch {
      return {
        handled: false,
        botReply: {
          text: `${options.lastWeather.locationName}의 최근 날씨 context는 기억하고 있지만, 현재 상세 관측값을 다시 불러오지 못했습니다. 잠시 후 다시 질문해 주세요.`,
          speechText:
            "최근 날씨 context는 기억하고 있지만, 상세 관측값을 다시 불러오지 못했습니다.",
        },
      };
    }
  };

  const handleGeneralQaIntent = async (
    intent: Extract<ChatIntent, { type: "GENERAL_QA" }>,
    traceId: string,
  ): Promise<ChatbotRunResult> => {
    try {
      const startedAt = performance.now();
      const response = await answerGeneralQuestion(
        {
          question: intent.rawInput,
        },
        traceId,
      );
      options.logChatbotTiming(traceId, "general_qa_done", {
        elapsed_ms: (performance.now() - startedAt).toFixed(1),
        success: response.success,
        has_data: Boolean(response.data?.answerText),
      });

      if (!response.success || !response.data?.answerText) {
        throw new Error("General QA response is empty.");
      }

      options.rememberIntentContext(intent);

      return {
        handled: true,
        botReply: {
          text: response.data.answerText,
          speechText: response.data.speechText || response.data.answerText,
        },
      };
    } catch {
      options.logChatbotTiming(traceId, "general_qa_failed");
      return {
        handled: false,
        botReply: {
          text: "일반 설명 답변을 준비하지 못했습니다. 이슈, 날씨, 현재 화면과 연결된 질문으로 다시 물어봐 주세요.",
          speechText:
            "일반 설명 답변을 준비하지 못했습니다. 이슈나 날씨와 연결된 질문으로 다시 물어봐 주세요.",
        },
      };
    }
  };

  const handleWeatherIntent = async (
    intent: Extract<ChatIntent, { type: "WEATHER" }>,
    traceId: string,
  ): Promise<ChatbotRunResult> => {
    const locationQuery = intent.locationName?.trim() || "";
    if (!locationQuery) {
      return {
        botReply: buildModalReply(intent),
        handled: false,
      };
    }

    const historyReference = resolveWeatherHistoryReference(
      locationQuery,
      options.recentWeatherHistory,
    );
    if (historyReference.matched) {
      if (!historyReference.context) {
        return {
          handled: false,
          botReply: buildWeatherHistoryMissingReply(
            historyReference,
            options.recentWeatherHistory,
          ),
        };
      }

      const context = historyReference.context;
      requestWeatherLocationFocus(
        options,
        context.location,
        context.locationName,
      );
      const payload = buildWeatherModalPayload(
        context.location,
        context.query ?? context.locationName,
      );
      options.openInfoModal("weather", payload);
      options.rememberExecutedAction("OPEN_WEATHER_MODAL", {
        historyIndex: historyReference.index,
        locationName: context.locationName,
        source: "weather_history",
      });
      options.rememberIntentContext({
        ...intent,
        locationName: context.locationName,
        needsLocation: false,
      });

      const weatherReply = await buildWeatherReplyForLocation({
        location: context.location,
        logChatbotTiming: options.logChatbotTiming,
        payload,
        fallbackLabel: "같은 지역",
        traceId,
      });
      const referenceLabel = historyReference.label ?? "해당 기록";
      const botReply: ChatbotReply = {
        ...weatherReply,
        text: `${referenceLabel}로 조회한 곳은 ${context.locationName}입니다.\n\n${weatherReply.text}`,
        speechText:
          `${referenceLabel}로 조회한 곳은 ${context.locationName}입니다. ${
            weatherReply.speechText ?? weatherReply.text
          }`.trim(),
      };
      rememberSuccessfulWeatherLookup(
        options,
        context.location,
        payload,
        botReply,
      );

      return {
        handled: true,
        botReply,
      };
    }

    if (isCurrentLocationReference(locationQuery)) {
      const mapLocation = resolveMapWeatherLocation(options.mapViewContext);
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

      requestWeatherLocationFocus(options, mapLocation, "지도 위치");
      const payload = buildWeatherModalPayload(mapLocation);
      options.openInfoModal("weather", payload);
      options.rememberExecutedAction("OPEN_WEATHER_MODAL", {
        locationName: mapLocation.name ?? "지도 위치",
      });
      options.rememberIntentContext({
        ...intent,
        locationName: mapLocation.name ?? "지도 위치",
        needsLocation: false,
      });
      const botReply = await buildWeatherReplyForLocation({
        location: mapLocation,
        logChatbotTiming: options.logChatbotTiming,
        payload,
        fallbackLabel: "같은 위치",
        traceId,
      });
      rememberSuccessfulWeatherLookup(options, mapLocation, payload, botReply);

      return {
        handled: true,
        botReply,
      };
    }

    try {
      const resolveStartedAt = performance.now();
      const resolvedResponse = await resolveWeatherLocation(locationQuery);
      options.logChatbotTiming(traceId, "weather_resolve_done", {
        query: locationQuery,
        elapsed_ms: (performance.now() - resolveStartedAt).toFixed(1),
        success: resolvedResponse.success,
        has_data: Boolean(resolvedResponse.data),
      });
      if (resolvedResponse.success && resolvedResponse.data) {
        requestWeatherLocationFocus(
          options,
          resolvedResponse.data,
          locationQuery,
        );
        const payload = buildWeatherModalPayload(
          resolvedResponse.data,
          locationQuery,
        );
        options.openInfoModal("weather", payload);
        options.rememberExecutedAction("OPEN_WEATHER_MODAL", {
          locationName: locationQuery,
        });
        options.rememberIntentContext(intent);
        const botReply = await buildWeatherReplyForLocation({
          location: resolvedResponse.data,
          logChatbotTiming: options.logChatbotTiming,
          payload,
          fallbackLabel: "같은 지역",
          traceId,
        });
        rememberSuccessfulWeatherLookup(
          options,
          resolvedResponse.data,
          payload,
          botReply,
        );

        return {
          handled: true,
          botReply,
        };
      }

      const searchStartedAt = performance.now();
      const searchResponse = await searchWeatherLocations(locationQuery);
      options.logChatbotTiming(traceId, "weather_search_done", {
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
        requestWeatherLocationFocus(options, locations[0], locationQuery);
        const payload = buildWeatherModalPayload(locations[0], locationQuery);
        options.openInfoModal("weather", payload);
        options.rememberExecutedAction("OPEN_WEATHER_MODAL", {
          locationName: locationQuery,
        });
        options.rememberIntentContext(intent);
        const botReply = await buildWeatherReplyForLocation({
          location: locations[0],
          logChatbotTiming: options.logChatbotTiming,
          payload,
          fallbackLabel: "같은 지역",
          traceId,
        });
        rememberSuccessfulWeatherLookup(
          options,
          locations[0],
          payload,
          botReply,
        );

        return {
          handled: true,
          botReply,
        };
      }

      if (locations.length > 1) {
        const representativeLocation = resolveRepresentativeWeatherLocation(
          locationQuery,
          locations,
        );
        if (representativeLocation) {
          requestWeatherLocationFocus(
            options,
            representativeLocation,
            locationQuery,
          );
          const payload = buildWeatherModalPayload(
            representativeLocation,
            locationQuery,
          );
          options.openInfoModal("weather", payload);
          options.rememberExecutedAction("OPEN_WEATHER_MODAL", {
            locationName: locationQuery,
          });
          options.rememberIntentContext(intent);
          const botReply = await buildWeatherReplyForLocation({
            location: representativeLocation,
            logChatbotTiming: options.logChatbotTiming,
            payload,
            fallbackLabel: "같은 지역",
            traceId,
          });
          rememberSuccessfulWeatherLookup(
            options,
            representativeLocation,
            payload,
            botReply,
          );

          return {
            handled: true,
            botReply,
          };
        }

        return {
          handled: false,
          botReply: {
            text: `${locationQuery}에 해당하는 지역이 여러 곳 있습니다. 확인하려는 지역을 선택해 주세요.`,
            speechText: `${locationQuery}에 해당하는 지역이 여러 곳 있습니다. 화면에서 지역을 선택해 주세요.`,
            actions: buildWeatherClarifyActions(locationQuery, locations),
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
      options.logChatbotTiming(traceId, "weather_intent_failed", {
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

  return {
    runIntent,
  };
}

type WeatherHistoryReferenceResult = {
  context: ChatbotRecentWeatherContext | null;
  index: number | null;
  label: string | null;
  matched: boolean;
};

const WEATHER_HISTORY_REFERENCE_CONTEXT_REGEX =
  /(말한|물어본|조회한|검색한|봤던|본|보여준|나라|지역|곳|위치|기록)/;

function resolveWeatherHistoryReference(
  input: string,
  history: ChatbotRecentWeatherContext[],
): WeatherHistoryReferenceResult {
  const reference = resolveWeatherHistoryIndex(input, history.length);
  const hasReferenceContext =
    WEATHER_HISTORY_REFERENCE_CONTEXT_REGEX.test(input);
  const hasRecencyReference = /(마지막|최근|방금|아까|직전)/.test(input);

  if (!reference || (!hasReferenceContext && !hasRecencyReference)) {
    return {
      context: null,
      index: null,
      label: null,
      matched: false,
    };
  }

  return {
    context:
      reference.index >= 0 && reference.index < history.length
        ? history[reference.index]
        : null,
    index: reference.index + 1,
    label: reference.label,
    matched: true,
  };
}

function resolveWeatherHistoryIndex(input: string, historyLength: number) {
  const normalized = input.toLowerCase().replace(/\s+/g, "");

  if (/(처음|첫번째|첫째|1번째|1번)/.test(normalized)) {
    return { index: 0, label: "첫 번째" };
  }

  if (/(두번째|둘째|2번째|2번)/.test(normalized)) {
    return { index: 1, label: "두 번째" };
  }

  if (/(세번째|셋째|3번째|3번)/.test(normalized)) {
    return { index: 2, label: "세 번째" };
  }

  if (/(네번째|넷째|4번째|4번)/.test(normalized)) {
    return { index: 3, label: "네 번째" };
  }

  if (/(다섯번째|다섯째|5번째|5번)/.test(normalized)) {
    return { index: 4, label: "다섯 번째" };
  }

  if (/(마지막|최근|방금|아까|직전)/.test(normalized)) {
    return {
      index: Math.max(historyLength - 1, 0),
      label: "최근",
    };
  }

  return null;
}

function buildWeatherHistoryMissingReply(
  reference: WeatherHistoryReferenceResult,
  history: ChatbotRecentWeatherContext[],
): ChatbotReply {
  if (history.length === 0) {
    return {
      text: '최근 날씨 조회 기록이 아직 없습니다. 먼저 "서울 날씨 어때?"처럼 지역 날씨를 확인한 뒤 이어서 물어봐 주세요.',
      speechText:
        "최근 날씨 조회 기록이 아직 없습니다. 먼저 지역 날씨를 확인한 뒤 이어서 물어봐 주세요.",
    };
  }

  const knownHistoryText = history
    .map((context, index) => `${index + 1}. ${context.locationName}`)
    .join("\n");
  const referenceLabel = reference.label ?? "해당";

  return {
    text: `최근 날씨 조회 기록에서 ${referenceLabel} 항목을 찾지 못했습니다.\n\n현재 기억하는 날씨 조회 기록은 ${history.length}개입니다.\n\n${knownHistoryText}`,
    speechText: `최근 날씨 조회 기록에서 ${referenceLabel} 항목을 찾지 못했습니다. 현재 기억하는 날씨 조회 기록은 ${history.length}개입니다.`,
  };
}

type CountryIssueDateRequest =
  | HistoricalIssueDateRequest
  | FutureIssueDateRequest;

type FutureIssueDateRequest = {
  isoDate: string;
  kind: "future";
  label: string;
};

type HistoricalIssueDateRequest = {
  asOf: string;
  kind: "past";
  isoDate: string;
  label: string;
  note?: string;
};

const SEOUL_OFFSET_HOURS = 9;
const SEOUL_OFFSET_MS = SEOUL_OFFSET_HOURS * 60 * 60 * 1000;

function resolveCountryIssueDateRequest(
  input: string,
  dateText?: string | null,
): CountryIssueDateRequest | null {
  const trimmedInput = [input, dateText]
    .filter((value): value is string => Boolean(value?.trim()))
    .join(" ")
    .trim();

  if (/(다음\s*주|내주)/.test(trimmedInput)) {
    return buildRelativeFutureIssueDateRequest(7, "다음주");
  }

  if (/모레/.test(trimmedInput)) {
    return buildRelativeFutureIssueDateRequest(2, "모레");
  }

  if (/내일/.test(trimmedInput)) {
    return buildRelativeFutureIssueDateRequest(1, "내일");
  }

  if (/(어제|어저께)/.test(trimmedInput)) {
    return buildRelativeSeoulIssueDateRequest(-1, "어제");
  }

  if (/(그제|그저께)/.test(trimmedInput)) {
    return buildRelativeSeoulIssueDateRequest(-2, "그제");
  }

  if (/(지난|저번)\s*주/.test(trimmedInput)) {
    return buildPreviousWeekIssueDateRequest();
  }

  if (/(일주일|1\s*주)\s*전/.test(trimmedInput)) {
    return buildRelativeSeoulIssueDateRequest(-7, "일주일 전");
  }

  if (/(지난|저번)\s*달/.test(trimmedInput)) {
    return buildPreviousMonthIssueDateRequest();
  }

  const isoDateMatch = trimmedInput.match(
    /(20\d{2})[-./년\s]+(\d{1,2})[-./월\s]+(\d{1,2})일?/,
  );
  if (isoDateMatch) {
    return buildExplicitSeoulIssueDateRequest(
      Number(isoDateMatch[1]),
      Number(isoDateMatch[2]),
      Number(isoDateMatch[3]),
    );
  }

  const monthDayMatch = trimmedInput.match(/(\d{1,2})월\s*(\d{1,2})일/);
  if (monthDayMatch) {
    const today = getSeoulDateParts(0);
    return buildExplicitSeoulIssueDateRequest(
      today.year,
      Number(monthDayMatch[1]),
      Number(monthDayMatch[2]),
    );
  }

  return null;
}

function buildRelativeSeoulIssueDateRequest(
  dayOffset: number,
  label: string,
): HistoricalIssueDateRequest {
  const dateParts = getSeoulDateParts(dayOffset);
  return {
    kind: "past",
    label,
    isoDate: formatDateParts(dateParts),
    asOf: formatSeoulEndOfDayAsOf(dateParts),
  };
}

function buildRelativeFutureIssueDateRequest(
  dayOffset: number,
  label: string,
): FutureIssueDateRequest {
  const dateParts = getSeoulDateParts(dayOffset);
  return {
    kind: "future",
    label,
    isoDate: formatDateParts(dateParts),
  };
}

function buildPreviousWeekIssueDateRequest(): HistoricalIssueDateRequest {
  const today = getSeoulDateParts(0);
  const todayUtc = Date.UTC(today.year, today.month - 1, today.day);
  const dayOfWeek = new Date(todayUtc).getUTCDay();
  const daysSincePreviousSunday = dayOfWeek === 0 ? 7 : dayOfWeek;
  const target = new Date(
    todayUtc - daysSincePreviousSunday * 24 * 60 * 60 * 1000,
  );
  const dateParts = {
    year: target.getUTCFullYear(),
    month: target.getUTCMonth() + 1,
    day: target.getUTCDate(),
  };
  const isoDate = formatDateParts(dateParts);

  return {
    kind: "past",
    label: `지난주 말(${isoDate})`,
    isoDate,
    asOf: formatSeoulEndOfDayAsOf(dateParts),
    note: "주간 집계가 아니라 지난주 말 기준 최신 수집 이슈입니다.",
  };
}

function buildPreviousMonthIssueDateRequest(): HistoricalIssueDateRequest {
  const today = getSeoulDateParts(0);
  const lastDayOfPreviousMonth = new Date(
    Date.UTC(today.year, today.month - 1, 0),
  );
  const dateParts = {
    year: lastDayOfPreviousMonth.getUTCFullYear(),
    month: lastDayOfPreviousMonth.getUTCMonth() + 1,
    day: lastDayOfPreviousMonth.getUTCDate(),
  };
  const isoDate = formatDateParts(dateParts);

  return {
    kind: "past",
    label: `지난달 말(${isoDate})`,
    isoDate,
    asOf: formatSeoulEndOfDayAsOf(dateParts),
    note: "월간 집계가 아니라 지난달 말 기준 최신 수집 이슈입니다.",
  };
}

function buildExplicitSeoulIssueDateRequest(
  year: number,
  month: number,
  day: number,
): CountryIssueDateRequest | null {
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day)
  ) {
    return null;
  }

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const dateParts = { year, month, day };
  const isoDate = formatDateParts(dateParts);
  const today = getSeoulDateParts(0);
  if (compareDateParts(dateParts, today) > 0) {
    return {
      kind: "future",
      label: `${month}월 ${day}일`,
      isoDate,
    };
  }

  return {
    kind: "past",
    label: `${month}월 ${day}일`,
    isoDate,
    asOf: formatSeoulEndOfDayAsOf(dateParts),
  };
}

function getSeoulDateParts(dayOffset: number) {
  const shiftedNow = new Date(Date.now() + SEOUL_OFFSET_MS);
  const targetUtcTime = Date.UTC(
    shiftedNow.getUTCFullYear(),
    shiftedNow.getUTCMonth(),
    shiftedNow.getUTCDate() + dayOffset,
  );
  const target = new Date(targetUtcTime);

  return {
    year: target.getUTCFullYear(),
    month: target.getUTCMonth() + 1,
    day: target.getUTCDate(),
  };
}

function formatDateParts(dateParts: {
  year: number;
  month: number;
  day: number;
}) {
  return [
    dateParts.year,
    String(dateParts.month).padStart(2, "0"),
    String(dateParts.day).padStart(2, "0"),
  ].join("-");
}

function formatSeoulEndOfDayAsOf(dateParts: {
  year: number;
  month: number;
  day: number;
}) {
  return `${formatDateParts(dateParts)}T23:59:59+09:00`;
}

function compareDateParts(
  left: {
    year: number;
    month: number;
    day: number;
  },
  right: {
    year: number;
    month: number;
    day: number;
  },
) {
  const leftTime = Date.UTC(left.year, left.month - 1, left.day);
  const rightTime = Date.UTC(right.year, right.month - 1, right.day);
  return leftTime - rightTime;
}

async function buildDatedCountryIssueListReply(
  country: CountryCatalogItem,
  dateRequest: HistoricalIssueDateRequest,
): Promise<ChatbotReply> {
  try {
    const response = await getChatbotCountryIssueFeed(country.countryId, {
      asOf: dateRequest.asOf,
    });

    if (!response.success || !response.data) {
      return buildDatedIssueFeedUnavailableReply(country, dateRequest);
    }

    return formatDatedCountryIssueListReply(
      country,
      dateRequest,
      response.data,
    );
  } catch {
    return buildDatedIssueFeedUnavailableReply(country, dateRequest);
  }
}

async function buildDatedCountryIssueDetailReply(
  intent: Extract<ChatIntent, { type: "COUNTRY_ISSUE_DETAIL" }>,
  dateRequest: HistoricalIssueDateRequest,
): Promise<ChatbotReply> {
  if (!intent.country) {
    return buildCountrySelectionReply();
  }

  try {
    const response = await getChatbotCountryIssueFeed(
      intent.country.countryId,
      {
        asOf: dateRequest.asOf,
      },
    );

    if (!response.success || !response.data) {
      return buildDatedIssueFeedUnavailableReply(intent.country, dateRequest);
    }

    const matchedIssue = resolveDatedIssueFeedItem(
      intent,
      response.data.issues,
    );
    if (!matchedIssue) {
      return {
        text: `${dateRequest.label} 기준 ${intent.country.countryName} 이슈 목록에서 말씀하신 항목을 찾지 못했습니다.\n\n${formatDatedIssueTitles(response.data.issues)}`,
        speechText: `${dateRequest.label} 기준 ${intent.country.countryName} 이슈 목록에서 말씀하신 항목을 찾지 못했습니다.`,
      };
    }

    return formatDatedCountryIssueDetailReply(
      intent.country,
      dateRequest,
      response.data,
      matchedIssue,
    );
  } catch {
    return buildDatedIssueFeedUnavailableReply(intent.country, dateRequest);
  }
}

function formatDatedCountryIssueListReply(
  country: CountryCatalogItem,
  dateRequest: HistoricalIssueDateRequest,
  feed: ChatbotCountryIssueFeed,
): ChatbotReply {
  if (feed.issues.length === 0) {
    return {
      text: `${dateRequest.label} 기준 ${country.countryName} 이슈를 찾지 못했습니다.\n\n해당 시점 이전의 수집 파이프라인 데이터가 없거나, 이 나라에 연결된 이슈가 아직 없을 수 있어요.`,
      speechText: `${dateRequest.label} 기준 ${country.countryName} 이슈를 찾지 못했습니다.`,
    };
  }

  const runAtText = formatPipelineRunAt(feed.pipelineRun?.runAt ?? null);
  const issueListText = formatDatedIssueTitles(feed.issues);
  const noteText = dateRequest.note ? `\n\n참고: ${dateRequest.note}` : "";

  return {
    text: `${dateRequest.label} 기준 ${country.countryName}의 주요 이슈 ${feed.issues.length}개입니다.${runAtText ? `\n\n기준 수집 시각: ${runAtText}` : ""}${noteText}\n\n${issueListText}\n\n날짜가 지정된 요청이라 현재 화면의 기본 이슈 목록을 대신 열지는 않았어요. 자세히 보려면 "${dateRequest.label} ${country.countryName} 1번 이슈 설명해줘"처럼 물어봐 주세요.`,
    speechText: `${dateRequest.label} 기준 ${country.countryName}의 주요 이슈 ${feed.issues.length}개를 찾았습니다.`,
  };
}

function formatDatedCountryIssueDetailReply(
  country: CountryCatalogItem,
  dateRequest: HistoricalIssueDateRequest,
  feed: ChatbotCountryIssueFeed,
  issue: ChatbotIssueFeedItem,
): ChatbotReply {
  const issueIndex = feed.issues.findIndex(
    (candidate) => candidate.id === issue.id,
  );
  const issueNumberText = issueIndex >= 0 ? `${issueIndex + 1}번 ` : "";
  const runAtText = formatPipelineRunAt(feed.pipelineRun?.runAt ?? null);
  const sourcesText = formatArticleSources(issue.summaryArticles);
  const noteText = dateRequest.note ? `\n\n참고: ${dateRequest.note}` : "";

  return {
    text: `${dateRequest.label} 기준 ${country.countryName}의 ${issueNumberText}이슈는 "${issue.title}"입니다.${runAtText ? `\n\n기준 수집 시각: ${runAtText}` : ""}${noteText}\n\n${issue.summary}${sourcesText ? `\n\n근거/출처:\n${sourcesText}` : ""}`,
    speechText: `${dateRequest.label} 기준 ${country.countryName}의 ${issueNumberText}이슈는 ${issue.title}입니다.`,
  };
}

function buildFutureCountryIssueReply(
  country: CountryCatalogItem,
  dateRequest: FutureIssueDateRequest,
): ChatbotReply {
  return {
    text: `${dateRequest.label}(${dateRequest.isoDate}) 기준 ${country.countryName} 이슈는 아직 수집된 데이터가 없습니다.\n\n미래 시점의 이슈를 오늘 목록으로 대신 열면 오해가 생길 수 있어서 화면을 바꾸지 않았어요. 오늘 또는 과거 날짜로 다시 물어봐 주세요.`,
    speechText: `${dateRequest.label} 기준 ${country.countryName} 이슈는 아직 수집된 데이터가 없습니다.`,
  };
}

function buildDatedIssueFeedUnavailableReply(
  country: CountryCatalogItem,
  dateRequest: HistoricalIssueDateRequest,
): ChatbotReply {
  return {
    text: `${dateRequest.label} 기준 ${country.countryName} 이슈 데이터를 불러오지 못했습니다.\n\n현재 이슈 목록과 날짜가 다른 요청이라, 오늘 기준 화면 목록을 대신 열지는 않았어요. 잠시 후 다시 시도해 주세요.`,
    speechText: `${dateRequest.label} 기준 ${country.countryName} 이슈 데이터를 불러오지 못했습니다.`,
  };
}

function resolveDatedIssueFeedItem(
  intent: Extract<ChatIntent, { type: "COUNTRY_ISSUE_DETAIL" }>,
  issues: ChatbotIssueFeedItem[],
) {
  if (intent.issueNumber !== null) {
    return issues[intent.issueNumber - 1] ?? null;
  }

  const requestedTitle =
    intent.requestedIssueName ?? intent.issue?.title ?? null;
  if (!requestedTitle) {
    return null;
  }

  const normalizedTitle = normalizeIssueLookupText(requestedTitle);
  return (
    issues.find(
      (issue) => normalizeIssueLookupText(issue.title) === normalizedTitle,
    ) ??
    issues.find((issue) =>
      normalizeIssueLookupText(issue.title).includes(normalizedTitle),
    ) ??
    null
  );
}

function normalizeIssueLookupText(value: string) {
  return value.toLowerCase().replace(/[^0-9a-z가-힣]/g, "");
}

function formatDatedIssueTitles(issues: ChatbotIssueFeedItem[]) {
  if (issues.length === 0) {
    return "표시할 이슈가 없습니다.";
  }

  return issues
    .map((issue, index) => {
      const summary = issue.summary?.trim();
      return `${index + 1}. ${issue.title}${summary ? `\n   ${summary}` : ""}`;
    })
    .join("\n");
}

function formatPipelineRunAt(runAt: string | null) {
  if (!runAt) {
    return null;
  }

  const parsed = new Date(runAt);
  if (Number.isNaN(parsed.getTime())) {
    return runAt;
  }

  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Seoul",
  }).format(parsed);
}

function formatArticleSources(
  sources: ChatbotIssueFeedItem["summaryArticles"],
) {
  return sources
    .slice(0, 3)
    .map((source, index) => {
      const sourceName = source.sourceName ? ` (${source.sourceName})` : "";
      return `${index + 1}. ${source.title}${sourceName}${source.url ? `\n   ${source.url}` : ""}`;
    })
    .join("\n");
}

function buildScreenContextReply(
  options: Pick<
    UseChatbotIntentRunnerOptions,
    | "activeModal"
    | "countryCatalogById"
    | "infoModal"
    | "lastWeather"
    | "mapViewContext"
    | "rightPanel"
  >,
): ChatbotReply {
  const infoModalReply = buildInfoModalScreenContextReply(options);
  if (infoModalReply) {
    return infoModalReply;
  }

  const activeModalReply = buildActiveModalScreenContextReply(
    options.activeModal,
  );
  if (activeModalReply) {
    return activeModalReply;
  }

  const issuePanelReply = buildIssuePanelScreenContextReply(options);
  if (issuePanelReply) {
    return issuePanelReply;
  }

  const selectedPlace = options.mapViewContext.selectedPlace;
  if (selectedPlace) {
    const placeLabel =
      selectedPlace.name || selectedPlace.address || "선택한 장소";
    const addressText =
      selectedPlace.address && selectedPlace.address !== placeLabel
        ? `\n\n위치: ${selectedPlace.address}`
        : "";

    return {
      text: `이건 "${placeLabel}" 주변을 보는 지도 화면입니다.${addressText}\n\n장소 위치를 기준으로 지도를 보고 있고, 여기 날씨나 주변 맥락을 이어서 물어볼 수 있는 상태예요.`,
      speechText: `${placeLabel} 주변을 보는 지도 화면입니다.`,
    };
  }

  if (options.mapViewContext.countryName) {
    return {
      text: `이건 ${options.mapViewContext.countryName} 주변을 보는 지도 화면입니다.\n\n국가나 지역을 기준으로 지구본과 지도를 탐색하고, 이슈나 날씨 질문으로 이어갈 수 있는 상태예요.`,
      speechText: `${options.mapViewContext.countryName} 주변을 보는 지도 화면입니다.`,
    };
  }

  return {
    text: "이건 지구본 기반 메인 화면입니다.\n\n국가를 선택하면 국가별 이슈를 볼 수 있고, 장소나 날씨를 물으면 지도와 날씨 화면으로 이어지는 기본 탐색 화면이에요.",
    speechText: "지구본 기반 메인 화면입니다.",
  };
}

function buildInfoModalScreenContextReply(
  options: Pick<UseChatbotIntentRunnerOptions, "infoModal" | "lastWeather">,
): ChatbotReply | null {
  if (!options.infoModal.open || !options.infoModal.type) {
    return null;
  }

  if (options.infoModal.type === "weather") {
    const locationName =
      options.infoModal.payload?.weatherLocationName?.trim() ||
      options.infoModal.payload?.weatherResolvedLocation?.name ||
      options.infoModal.payload?.weatherResolvedLocation?.country ||
      options.lastWeather?.locationName ||
      null;
    const summaryText = options.lastWeather?.summaryText?.trim();

    if (!locationName) {
      return {
        text: "이건 날씨 확인 화면입니다.\n\n지역을 검색해서 오늘 날씨, 기온, 강수, 바람 같은 정보를 확인하는 화면이에요.",
        speechText: "날씨 확인 화면입니다.",
      };
    }

    return {
      text: `이건 ${locationName}의 날씨 화면입니다.\n\n오늘 날씨, 기온, 강수, 바람 같은 정보를 확인하는 화면이에요.${summaryText ? `\n\n최근 조회 요약: ${summaryText}` : ""}`,
      speechText: `${locationName}의 날씨 화면입니다.`,
    };
  }

  if (options.infoModal.type === "world_top_issues") {
    return {
      text: "이건 주요 글로벌 이슈 화면입니다.\n\n전세계에서 지금 크게 볼 만한 이슈를 모아서 보여주는 화면이에요. 각 항목을 선택하면 관련 국가와 이슈 흐름을 더 자세히 볼 수 있습니다.",
      speechText: "주요 글로벌 이슈 화면입니다.",
    };
  }

  if (options.infoModal.type === "personalized_issues") {
    return {
      text: "이건 맞춤 이슈 화면입니다.\n\n사용자의 관심사와 관련도가 높은 이슈를 모아서 보여주는 화면이에요. 여기서 선택한 이슈를 기준으로 배경이나 영향도 이어서 물어볼 수 있습니다.",
      speechText: "맞춤 이슈 화면입니다.",
    };
  }

  return null;
}

function buildActiveModalScreenContextReply(
  activeModal: ActiveModal,
): ChatbotReply | null {
  if (activeModal === "none") {
    return null;
  }

  if (activeModal === "login") {
    return {
      text: "이건 로그인 화면입니다.\n\n계정으로 접속해서 맞춤 이슈나 개인 설정을 사용할 수 있게 하는 화면이에요.",
      speechText: "로그인 화면입니다.",
    };
  }

  if (activeModal === "mypage") {
    return {
      text: "이건 마이페이지 화면입니다.\n\n계정 정보와 사용자 설정을 확인하거나 관리하는 화면이에요.",
      speechText: "마이페이지 화면입니다.",
    };
  }

  return {
    text: "이건 회원가입 화면입니다.\n\n서비스 사용을 위한 계정 정보를 입력하고 가입 절차를 진행하는 화면이에요.",
    speechText: "회원가입 화면입니다.",
  };
}

function buildIssuePanelScreenContextReply(
  options: Pick<
    UseChatbotIntentRunnerOptions,
    "countryCatalogById" | "rightPanel"
  >,
): ChatbotReply | null {
  const countryId = options.rightPanel.countryId;
  if (!countryId) {
    return null;
  }

  const country = options.countryCatalogById.get(countryId);
  if (!country) {
    return null;
  }

  const issue = options.rightPanel.issueId
    ? (country.issues.find(
        (candidate) => candidate.id === options.rightPanel.issueId,
      ) ?? null)
    : null;
  const subIssue =
    issue && options.rightPanel.subIssueId
      ? (issue.subIssues.find(
          (candidate) => candidate.id === options.rightPanel.subIssueId,
        ) ?? null)
      : null;

  if (issue && subIssue) {
    return {
      text: `이건 ${country.countryName}의 "${issue.title}" 이슈 안에 있는 "${subIssue.title}" 하위 이슈 상세 화면입니다.\n\n${subIssue.detail}`,
      speechText: `${issue.title}의 ${subIssue.title} 하위 이슈 상세 화면입니다.`,
    };
  }

  if (issue) {
    return {
      text: `이건 ${country.countryName}의 "${issue.title}" 이슈 상세 화면입니다.\n\n${issue.summary}`,
      speechText: `${country.countryName}의 ${issue.title} 이슈 상세 화면입니다.`,
    };
  }

  const issuePreview = country.issues
    .slice(0, 3)
    .map((candidate, index) => `${index + 1}. ${candidate.title}`)
    .join("\n");

  return {
    text: `이건 ${country.countryName}의 주요 이슈 목록 화면입니다.\n\n현재 이 나라와 관련된 주요 이슈를 훑어보는 화면이에요.${issuePreview ? `\n\n상단 이슈 예시:\n${issuePreview}` : ""}`,
    speechText: `${country.countryName}의 주요 이슈 목록 화면입니다.`,
  };
}

function rememberSuccessfulWeatherLookup(
  options: Pick<UseChatbotIntentRunnerOptions, "rememberWeatherContext">,
  location: WeatherLocation,
  payload: InfoModalPayload,
  reply: ChatbotReply,
) {
  const locationName =
    payload.weatherLocationName?.trim() ||
    location.name ||
    location.country ||
    "날씨 위치";

  options.rememberWeatherContext({
    locationName,
    query: payload.weatherLocationName ?? null,
    location,
    summaryText: reply.speechText ?? reply.text,
    viewedAt: new Date().toISOString(),
  });
}

function buildIssueQaFallbackReply(
  intent: Extract<ChatIntent, { type: "ISSUE_QA" }>,
): ChatbotReply {
  if (!intent.issue) {
    return {
      text: "어떤 이슈에 대해 궁금한가요? 먼저 이슈를 선택해 주세요.",
      speechText: "어떤 이슈에 대해 궁금한가요? 먼저 이슈를 선택해 주세요.",
    };
  }

  const targetTitle = intent.subIssue?.title ?? intent.issue.title;
  const summary = intent.subIssue?.detail ?? intent.issue.summary;

  return {
    text: `"${targetTitle}"에 대해 현재 화면에 있는 요약 기준으로 답변드릴게요.\n\n${summary}\n\n관련 기사 기반의 추가 근거는 아직 불러오지 못했습니다.`,
    speechText: `${targetTitle}에 대해 현재 화면에 있는 요약 기준으로 답변드릴게요.`,
  };
}

function buildIssueQaSpeechText(answer: string) {
  const [firstParagraph] = answer.split(/\n\s*\n/);
  return firstParagraph?.trim() || "이슈에 대한 답변을 준비했습니다.";
}

function shouldEscalateUnknownToWeatherQa(input: string) {
  return (
    /(날씨|기온|온도|춥|추워|추운|덥|더워|더운|비|눈|강수|습도|바람|풍속|체감|기후)/.test(
      input,
    ) &&
    /(왜|왤캐|왤케|이유|원인|배경|차이|비교|설명|어때|어떻게|여기|현재|오늘|지금)/.test(
      input,
    )
  );
}

function isContextDependentWeatherQa(input: string) {
  return /(이렇게|아까|방금|최근|이전|전에|여기|지금|오늘|현재|방금\s*본|아까\s*본)/.test(
    input,
  );
}

function isCurrentWeatherQaQuestion(input: string) {
  return /(여기|여긴|여기도|여기요|현재\s*위치|지금\s*여기|이곳|이쪽)/.test(
    input,
  );
}

async function loadTodayWeatherForContext(
  context: ChatbotRecentWeatherContext,
) {
  return loadTodayWeatherForLocation(
    context.location,
    context.query ?? undefined,
  );
}

async function loadTodayWeatherForLocation(
  location: WeatherLocation,
  searchQuery?: string | null,
) {
  const response = await getTodayWeather({
    latitude: location.latitude,
    longitude: location.longitude,
    searchQuery: searchQuery ?? undefined,
    locationName: location.name ?? undefined,
    country: location.country ?? undefined,
    timezone: location.timezone ?? undefined,
  });

  if (!response.success || !response.data) {
    throw new Error(response.error?.message ?? "Weather lookup failed");
  }

  return response.data;
}

async function buildWeatherQaReply({
  comparisonWeather,
  question,
  traceId,
  weather,
}: {
  comparisonWeather?: WeatherToday | null;
  question: string;
  traceId: string;
  weather?: WeatherToday | null;
}): Promise<ChatbotReply> {
  const response = await answerWeatherQuestion(
    {
      question,
      weather: weather ?? null,
      comparisonWeather: comparisonWeather ?? null,
    },
    traceId,
  );

  if (!response.success || !response.data?.answerText) {
    throw new Error(response.error?.message ?? "Weather QA failed");
  }

  return {
    text: response.data.answerText,
    speechText: response.data.speechText || response.data.answerText,
  };
}

function formatWeatherTodayLocation(weather: WeatherToday) {
  return weather.location.name ?? weather.location.country ?? "해당 지역";
}

function requestWeatherLocationFocus(
  options: Pick<UseChatbotIntentRunnerOptions, "requestMapLocationFocus">,
  location: WeatherLocation,
  fallbackName?: string | null,
) {
  options.requestMapLocationFocus(
    buildWeatherLocationFocus(location, fallbackName),
  );
}

function buildWeatherLocationFocus(
  location: WeatherLocation,
  fallbackName?: string | null,
): PendingMapLocationFocus {
  const fallbackLabel = fallbackName?.trim() || null;
  const resolvedLabel = formatWeatherLocationLabel(location);
  const name = fallbackLabel ?? resolvedLabel;
  const address = [resolvedLabel, location.country]
    .filter((part): part is string => Boolean(part && part !== name))
    .join(" · ");

  return {
    id: [
      "weather",
      location.latitude.toFixed(5),
      location.longitude.toFixed(5),
      name,
    ].join(":"),
    name,
    address: address || `${name} 날씨 위치`,
    lat: location.latitude,
    lng: location.longitude,
    primaryType: "weather",
  };
}

async function buildWeatherReplyForLocation({
  fallbackLabel,
  location,
  logChatbotTiming,
  payload,
  traceId,
}: {
  fallbackLabel: string;
  location: WeatherLocation;
  logChatbotTiming: ChatbotTimingLogger;
  payload: InfoModalPayload;
  traceId: string;
}): Promise<ChatbotReply> {
  const speechText = await resolveWeatherSpeechText(
    location,
    payload,
    traceId,
    logChatbotTiming,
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
}

async function resolveWeatherSpeechText(
  location: WeatherLocation,
  payload: InfoModalPayload,
  traceId: string,
  logChatbotTiming: ChatbotTimingLogger,
) {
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
}

function resolveMapWeatherLocation(mapViewContext: MapViewContext) {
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
}
