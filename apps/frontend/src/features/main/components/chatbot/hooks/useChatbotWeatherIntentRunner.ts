import { buildModalReply } from "@/features/main/components/chatbot/core/chatbot.logic";
import type { ChatbotReply, ChatbotRunResult } from "@/features/main/components/chatbot/core/chatbot.types";
import type { ChatIntent } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import {
  buildWeatherClarifyActions,
  buildWeatherModalPayload,
  isCurrentLocationReference,
  resolveRepresentativeWeatherLocation,
} from "@/features/main/components/chatbot/ui/chatbot.weather-ui";
import {
  resolveWeatherLocation,
  searchWeatherLocations,
} from "@/features/weather/service";
import type { UseChatbotIntentRunnerOptions } from "@/features/main/components/chatbot/hooks/useChatbotIntentRunner";
import {
  buildWeatherHistoryMissingReply,
  buildWeatherQaReply,
  buildWeatherReplyForLocation,
  formatWeatherTodayLocation,
  isContextDependentWeatherQa,
  isCurrentWeatherQaQuestion,
  loadTodayWeatherForContext,
  loadTodayWeatherForLocation,
  openWeatherLocationModal,
  rememberSuccessfulWeatherLookup,
  resolveMapWeatherLocation,
  resolveWeatherHistoryReference,
} from "@/features/main/components/chatbot/hooks/useChatbotIntentRunner.helpers";
export async function runWeatherQaIntent(
  options: UseChatbotIntentRunnerOptions,
    intent: Extract<ChatIntent, { type: "WEATHER_QA" }>,
    traceId: string,
  ): Promise<ChatbotRunResult> {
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
  }

export async function runWeatherIntent(
  options: UseChatbotIntentRunnerOptions,
  intent: Extract<ChatIntent, { type: "WEATHER" }>,
  traceId: string,
): Promise<ChatbotRunResult> {
  const locationQuery = intent.locationName?.trim() || "";
  if (!locationQuery) {
    if (intent.dateKey && options.lastWeather) {
      const context = options.lastWeather;
      const payload = openWeatherLocationModal(options, {
        location: context.location,
        focusName: context.locationName,
        query: context.query ?? context.locationName,
        selectedDateKey: intent.dateKey,
        actionLocationName: context.locationName,
        actionParams: {
          source: "weather_date_follow_up",
          selectedDateKey: intent.dateKey,
        },
        intentContext: {
          ...intent,
          locationName: context.locationName,
          needsLocation: false,
        },
      });

      const botReply = await buildWeatherReplyForLocation({
        dateKey: intent.dateKey,
        dateLabel: intent.dateLabel,
        location: context.location,
        logChatbotTiming: options.logChatbotTiming,
        payload,
        fallbackLabel: "같은 지역",
        traceId,
      });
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
    const payload = openWeatherLocationModal(options, {
      location: context.location,
      focusName: context.locationName,
      query: context.query ?? context.locationName,
      actionLocationName: context.locationName,
      actionParams: {
        historyIndex: historyReference.index,
        source: "weather_history",
      },
      selectedDateKey: intent.dateKey,
      intentContext: {
        ...intent,
        locationName: context.locationName,
        needsLocation: false,
      },
    });

    const weatherReply = await buildWeatherReplyForLocation({
      dateKey: intent.dateKey,
      dateLabel: intent.dateLabel,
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

    const mapLocationName = mapLocation.name ?? "지도 위치";
      const payload = openWeatherLocationModal(options, {
        location: mapLocation,
        focusName: "지도 위치",
        selectedDateKey: intent.dateKey,
        actionLocationName: mapLocationName,
        intentContext: {
          ...intent,
        locationName: mapLocationName,
        needsLocation: false,
      },
    });
    const botReply = await buildWeatherReplyForLocation({
      dateKey: intent.dateKey,
      dateLabel: intent.dateLabel,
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
      const payload = openWeatherLocationModal(options, {
        location: resolvedResponse.data,
        focusName: locationQuery,
        query: locationQuery,
        selectedDateKey: intent.dateKey,
        actionLocationName: locationQuery,
        intentContext: intent,
      });
      const botReply = await buildWeatherReplyForLocation({
        dateKey: intent.dateKey,
        dateLabel: intent.dateLabel,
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
      const payload = openWeatherLocationModal(options, {
        location: locations[0],
        focusName: locationQuery,
        query: locationQuery,
        selectedDateKey: intent.dateKey,
        actionLocationName: locationQuery,
        intentContext: intent,
      });
      const botReply = await buildWeatherReplyForLocation({
        dateKey: intent.dateKey,
        dateLabel: intent.dateLabel,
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
          const payload = openWeatherLocationModal(options, {
            location: representativeLocation,
            focusName: locationQuery,
            query: locationQuery,
            selectedDateKey: intent.dateKey,
            actionLocationName: locationQuery,
            intentContext: intent,
          });
          const botReply = await buildWeatherReplyForLocation({
            dateKey: intent.dateKey,
            dateLabel: intent.dateLabel,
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
}
