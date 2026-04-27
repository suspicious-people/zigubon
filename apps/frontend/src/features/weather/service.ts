import {
  getTodayWeatherFromApi,
  resolveWeatherLocationFromApi,
  searchWeatherLocationsFromApi,
} from "@/features/weather/api.client";
import {
  getTodayWeatherFromServer,
  resolveWeatherLocationFromServer,
  searchWeatherLocationsFromServer,
} from "@/features/weather/api.server";
import { USE_BFF_PROXY } from "@/lib/constants";

type TodayWeatherQuery = {
  city?: string;
  latitude?: number;
  longitude?: number;
  searchQuery?: string;
  locationName?: string;
  country?: string;
  timezone?: string;
};

export function searchWeatherLocations(query: string) {
  return USE_BFF_PROXY
    ? searchWeatherLocationsFromServer(query)
    : searchWeatherLocationsFromApi(query);
}

export function resolveWeatherLocation(query: string) {
  return USE_BFF_PROXY
    ? resolveWeatherLocationFromServer(query)
    : resolveWeatherLocationFromApi(query);
}

export function getTodayWeather(params: TodayWeatherQuery) {
  return USE_BFF_PROXY
    ? getTodayWeatherFromServer(params)
    : getTodayWeatherFromApi(params);
}
