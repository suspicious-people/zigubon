import type { ChatbotRecentWeatherContext } from "@/features/main/components/chatbot/core/chatbot.context";
import type { ChatbotReply } from "@/features/main/components/chatbot/core/chatbot.types";
import type { ChatIntent } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import {
  buildRecentWeatherContext,
  buildWeatherLocationFocus,
  buildWeatherModalPayload,
} from "@/features/main/components/chatbot/ui/chatbot.weather-ui";
import { buildWeatherLookupSpeechText } from "@/features/main/components/chatbot/tts/chatbot.speech";
import { answerWeatherQuestion } from "@/features/main/components/chatbot/ai/chatbot.qa.api";
import {
  getTodayWeather,
  getWeatherForecast,
  getWeatherSpeechSummary,
} from "@/features/weather/service";
import type {
  DailyForecast,
  WeatherForecast,
  WeatherLocation,
  WeatherToday,
} from "@/features/weather/types";
import {
  formatForecastDateLabel,
  formatForecastDateTitle,
  getForecastDateKeys,
} from "@/features/weather/date-utils";
import type {
  InfoModalPayload,
  MapViewContext,
} from "@/store/ui-store";
import type { ChatbotTimingLogger, UseChatbotIntentRunnerOptions } from "@/features/main/components/chatbot/hooks/useChatbotIntentRunner";
export type WeatherHistoryReferenceResult = {
  context: ChatbotRecentWeatherContext | null;
  index: number | null;
  label: string | null;
  matched: boolean;
};

const WEATHER_HISTORY_REFERENCE_CONTEXT_REGEX =
  /(말한|물어본|조회한|검색한|봤던|본|보여준|나라|지역|곳|위치|기록)/;
const WEATHER_CHATBOT_REPLY_MAX_LENGTH = 100;

export function resolveWeatherHistoryReference(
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

export function resolveWeatherHistoryIndex(input: string, historyLength: number) {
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

export function buildWeatherHistoryMissingReply(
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

export function openWeatherLocationModal(
  options: Pick<
    UseChatbotIntentRunnerOptions,
    | "openInfoModal"
    | "rememberExecutedAction"
    | "rememberIntentContext"
    | "requestMapLocationFocus"
  >,
  params: {
    actionLocationName?: string | null;
    actionParams?: Record<string, unknown>;
    focusName?: string | null;
    intentContext?: ChatIntent;
    location: WeatherLocation;
    query?: string | null;
    selectedDateKey?: string | null;
  },
) {
  requestWeatherLocationFocus(options, params.location, params.focusName);
  const payload = buildWeatherModalPayload(
    params.location,
    params.query,
    params.selectedDateKey,
  );
  options.openInfoModal("weather", payload);
  options.rememberExecutedAction("OPEN_WEATHER_MODAL", {
    locationName:
      params.actionLocationName ??
      params.query ??
      params.focusName ??
      params.location.name ??
      "날씨 위치",
    ...(params.actionParams ?? {}),
  });

  if (params.intentContext) {
    options.rememberIntentContext(params.intentContext);
  }

  return payload;
}

export function rememberSuccessfulWeatherLookup(
  options: Pick<UseChatbotIntentRunnerOptions, "rememberWeatherContext">,
  location: WeatherLocation,
  payload: InfoModalPayload,
  reply: ChatbotReply,
) {
  options.rememberWeatherContext(
    buildRecentWeatherContext({
      locationName: payload.weatherLocationName,
      query: payload.weatherLocationName ?? null,
      summaryText: reply.speechText ?? reply.text,
      location,
    }),
  );
}

export function shouldEscalateUnknownToWeatherQa(input: string) {
  return (
    /(날씨|기온|온도|춥|추워|추운|덥|더워|더운|비|눈|강수|습도|바람|풍속|체감|기후)/.test(
      input,
    ) &&
    /(왜|왤캐|왤케|이유|원인|배경|차이|비교|설명|어때|어떻게|여기|현재|오늘|지금)/.test(
      input,
    )
  );
}

export function isContextDependentWeatherQa(input: string) {
  return /(이렇게|아까|방금|최근|이전|전에|여기|지금|오늘|현재|방금\s*본|아까\s*본)/.test(
    input,
  );
}

export function isCurrentWeatherQaQuestion(input: string) {
  return /(여기|여긴|여기도|여기요|현재\s*위치|지금\s*여기|이곳|이쪽)/.test(
    input,
  );
}

export async function loadTodayWeatherForContext(
  context: ChatbotRecentWeatherContext,
) {
  return loadTodayWeatherForLocation(
    context.location,
    context.query ?? undefined,
  );
}

export async function loadTodayWeatherForLocation(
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

export async function loadWeatherForecastForLocation(
  location: WeatherLocation,
  searchQuery?: string | null,
) {
  const forecastDateKeys = getForecastDateKeys();
  const response = await getWeatherForecast({
    latitude: location.latitude,
    longitude: location.longitude,
    searchQuery: searchQuery ?? undefined,
    locationName: location.name ?? undefined,
    country: location.country ?? undefined,
    timezone: location.timezone ?? undefined,
    startDate: forecastDateKeys[0],
    endDate: forecastDateKeys[forecastDateKeys.length - 1],
  });

  if (!response.success || !response.data) {
    throw new Error(response.error?.message ?? "Weather forecast lookup failed");
  }

  return response.data;
}

export async function buildWeatherQaReply({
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

  const answerText = limitWeatherChatbotReplyText(response.data.answerText);
  const speechText = limitWeatherChatbotReplyText(
    response.data.speechText || response.data.answerText,
  );

  return {
    text: answerText,
    speechText,
  };
}

export function formatWeatherTodayLocation(weather: WeatherToday) {
  return weather.location.name ?? weather.location.country ?? "해당 지역";
}

export function requestWeatherLocationFocus(
  options: Pick<UseChatbotIntentRunnerOptions, "requestMapLocationFocus">,
  location: WeatherLocation,
  fallbackName?: string | null,
) {
  options.requestMapLocationFocus(
    buildWeatherLocationFocus(location, fallbackName),
  );
}

export async function buildWeatherReplyForLocation({
  dateKey,
  dateLabel,
  fallbackLabel,
  location,
  logChatbotTiming,
  payload,
  traceId,
}: {
  dateKey?: string | null;
  dateLabel?: string | null;
  fallbackLabel: string;
  location: WeatherLocation;
  logChatbotTiming: ChatbotTimingLogger;
  payload: InfoModalPayload;
  traceId: string;
}): Promise<ChatbotReply> {
  if (dateKey) {
    return buildWeatherForecastReplyForLocation({
      dateKey,
      dateLabel,
      fallbackLabel,
      location,
      payload,
      traceId,
    });
  }

  const speechText = limitWeatherChatbotReplyText(
    await resolveWeatherSpeechText(
      location,
      payload,
      traceId,
      logChatbotTiming,
    ),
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

export async function buildWeatherForecastReplyForLocation({
  dateKey,
  dateLabel,
  fallbackLabel,
  location,
  payload,
}: {
  dateKey: string;
  dateLabel?: string | null;
  fallbackLabel: string;
  location: WeatherLocation;
  payload: InfoModalPayload;
  traceId: string;
}): Promise<ChatbotReply> {
  const forecast = await loadWeatherForecastForLocation(
    location,
    payload.weatherLocationName ?? undefined,
  );
  const selectedDaily =
    forecast.dailyForecast.find((item) => item.date === dateKey) ??
    forecast.dailyForecast[0] ??
    null;

  if (!selectedDaily) {
    throw new Error("Weather forecast is empty");
  }

  const selectedDateKey = selectedDaily.date;
  const selectedPayload = {
    ...payload,
    weatherSelectedDateKey: selectedDateKey,
  };
  const speechText = limitWeatherChatbotReplyText(
    buildWeatherForecastSpeechText(forecast, selectedDaily, dateLabel),
  );

  return {
    text: speechText,
    speechText,
    actions: [
      {
        kind: "info-modal",
        label: `${fallbackLabel} 다시 보기`,
        infoModalType: "weather",
        infoModalPayload: selectedPayload,
      },
    ],
  };
}

function buildWeatherForecastSpeechText(
  forecast: WeatherForecast,
  daily: DailyForecast,
  dateLabel?: string | null,
) {
  const locationName = formatWeatherForecastLocation(forecast);
  const resolvedDateLabel = dateLabel ?? formatForecastDateLabel(daily.date);
  const dateTitle = formatForecastDateTitle(daily.date);
  const hourlySummary = buildHourlyForecastSummary(forecast, daily.date);
  const precipitationText =
    daily.precipitationProbability >= 60
      ? "강수 가능성이 높아 우산을 챙기는 편이 좋습니다."
      : daily.precipitationProbability >= 30
        ? "강수 가능성이 조금 있으니 외출 전 한 번 더 확인해 주세요."
        : "강수 가능성은 낮은 편입니다.";

  return `${resolvedDateLabel} ${locationName} 날씨입니다.\n\n${dateTitle}은 ${daily.weather.label}이고, 기온은 최고 ${daily.temperature.max.toFixed(0)}도, 최저 ${daily.temperature.min.toFixed(0)}도입니다. 강수확률은 ${daily.precipitationProbability.toFixed(0)}%입니다. ${precipitationText}${hourlySummary}`;
}

function buildHourlyForecastSummary(
  forecast: WeatherForecast,
  dateKey: string,
) {
  const hourlyItems = forecast.hourlyForecast
    .filter((item) => item.time?.startsWith(dateKey))
    .slice(0, 3);

  if (hourlyItems.length === 0) {
    return "";
  }

  const summary = hourlyItems
    .map((item) => {
      const hour = item.time?.split("T")[1]?.slice(0, 2) ?? "--";
      return `${hour}시 ${item.temperature.toFixed(0)}도`;
    })
    .join(", ");

  return ` 시간대별로는 ${summary} 정도로 예상됩니다.`;
}

function formatWeatherForecastLocation(forecast: WeatherForecast) {
  return forecast.location.name ?? forecast.location.country ?? "해당 지역";
}

export async function resolveWeatherSpeechText(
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

function limitWeatherChatbotReplyText(text: string) {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= WEATHER_CHATBOT_REPLY_MAX_LENGTH) {
    return normalized;
  }

  return `${normalized
    .slice(0, WEATHER_CHATBOT_REPLY_MAX_LENGTH - 3)
    .trimEnd()}...`;
}

export function resolveMapWeatherLocation(mapViewContext: MapViewContext) {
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
