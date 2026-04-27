import { requestBff } from "@/lib/api-client";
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
