import {
  buildCountrySelectionReply,
  buildIssueNotFoundReply,
  buildIssueNumberOutOfRangeReply,
  buildIssueOpenReply,
  buildModalReply,
  buildSubIssueListReply,
  buildSubIssueNumberOutOfRangeReply,
  buildSubIssueOpenReply,
  formatIssueList,
} from "@/features/main/components/chatbot/chatbot.logic";
import {
  buildConfirmationReply,
  createPendingConfirmation,
  getConfirmationDraftForIntent,
  type PendingChatbotConfirmation,
} from "@/features/main/components/chatbot/chatbot.confirmation";
import type { ChatIntent } from "@/features/main/components/chatbot/chatbot.intent.types";
import { resolveChatbotInfoModalRequest } from "@/features/main/components/chatbot/chatbot.modal";
import type {
  ChatbotReply,
  ChatbotRunResult,
} from "@/features/main/components/chatbot/chatbot.types";
import {
  buildWeatherClarifyActions,
  formatWeatherLocationLabel,
  buildWeatherModalPayload,
  isCurrentLocationReference,
} from "@/features/main/components/chatbot/chatbot.weather-ui";
import { buildWeatherLookupSpeechText } from "@/features/main/components/chatbot/chatbot.speech";
import {
  getWeatherSpeechSummary,
  resolveWeatherLocation,
  searchWeatherLocations,
} from "@/features/weather/service";
import type { WeatherLocation } from "@/features/weather/types";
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
  infoModal: InfoModalState;
  isLoggedIn: boolean;
  logChatbotTiming: ChatbotTimingLogger;
  logout: () => void;
  mapViewContext: MapViewContext;
  openInfoModal: (type: InfoModalType, payload?: InfoModalPayload) => void;
  rememberExecutedAction: (
    actionId: string,
    params?: Record<string, unknown>,
  ) => void;
  rememberIntentContext: (intent: ChatIntent) => void;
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

    const shouldCloseWeatherModal =
      options.infoModal.open &&
      options.infoModal.type === "weather" &&
      (intent.type === "COUNTRY_ISSUE_DETAIL" ||
        intent.type === "COUNTRY_ISSUE_LIST");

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
    } else if (intent.type === "COUNTRY_ISSUE_DETAIL") {
      if (!intent.country) {
        botReply = buildCountrySelectionReply();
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
    } else if (intent.type === "COUNTRY_ISSUE_LIST") {
      if (!intent.country) {
        botReply = buildCountrySelectionReply();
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
        handled = true;
        options.rememberExecutedAction("OPEN_COUNTRY_ISSUES", {
          countryId: intent.country.countryId,
        });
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

      return {
        handled: true,
        botReply: await buildWeatherReplyForLocation({
          location: mapLocation,
          logChatbotTiming: options.logChatbotTiming,
          payload,
          fallbackLabel: "같은 위치",
          traceId,
        }),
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

        return {
          handled: true,
          botReply: await buildWeatherReplyForLocation({
            location: resolvedResponse.data,
            logChatbotTiming: options.logChatbotTiming,
            payload,
            fallbackLabel: "같은 지역",
            traceId,
          }),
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

        return {
          handled: true,
          botReply: await buildWeatherReplyForLocation({
            location: locations[0],
            logChatbotTiming: options.logChatbotTiming,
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
