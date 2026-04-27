import { requestBackend } from "@/lib/api-client";
import {
  WeatherLocationResolveApiResponse,
  WeatherLocationSearchApiResponse,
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

export function searchWeatherLocationsFromApi(query: string) {
  return requestBackend<WeatherLocationSearchApiResponse>(
    "/api/weather/search",
    {
      query: { query },
    },
  );
}

export function resolveWeatherLocationFromApi(query: string) {
  return requestBackend<WeatherLocationResolveApiResponse>(
    "/api/weather/resolve",
    {
      query: { query },
    },
  );
}

export function getTodayWeatherFromApi(params: TodayWeatherQuery) {
  return requestBackend<WeatherTodayApiResponse>("/api/weather/today", {
    query: params,
  });
}
