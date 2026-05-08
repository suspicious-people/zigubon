import { requestBff } from "@/lib/api-client";
import {
  WeatherLocationResolveApiResponse,
  WeatherLocationSearchApiResponse,
  WeatherForecastApiResponse,
  WeatherSpeechSummaryApiResponse,
  WeatherTodayApiResponse,
} from "@/features/weather/types";

type TodayWeatherQuery = {
  city?: string;
  latitude?: number;
  longitude?: number;
  searchQuery?: string;
  locationName?: string;
  country?: string;
  timezone?: string;
};

type ForecastWeatherQuery = TodayWeatherQuery & {
  startDate?: string;
  endDate?: string;
};

export function searchWeatherLocationsFromServer(query: string) {
  return requestBff<WeatherLocationSearchApiResponse>("/weather/search", {
    query: { query },
  });
}

export function resolveWeatherLocationFromServer(query: string) {
  return requestBff<WeatherLocationResolveApiResponse>("/weather/resolve", {
    query: { query },
  });
}

export function getTodayWeatherFromServer(params: TodayWeatherQuery) {
  return requestBff<WeatherTodayApiResponse>("/weather/today", {
    query: params,
  });
}

export function getWeatherForecastFromServer(params: ForecastWeatherQuery) {
  return requestBff<WeatherForecastApiResponse>("/weather/forecast", {
    query: params,
  });
}

export function getWeatherSpeechSummaryFromServer(
  params: TodayWeatherQuery,
  traceId?: string,
) {
  return requestBff<WeatherSpeechSummaryApiResponse>(
    "/weather/speech-summary",
    {
      query: params,
      headers: traceId ? { "x-chatbot-trace-id": traceId } : undefined,
    },
  );
}
