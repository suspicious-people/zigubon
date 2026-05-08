import {
  getTodayWeatherFromApi,
  getWeatherForecastFromApi,
  getWeatherSpeechSummaryFromApi,
  resolveWeatherLocationFromApi,
  searchWeatherLocationsFromApi,
} from "@/features/weather/api.client";
import { searchPlacesByText } from "@/features/main/place-search.api";
import {
  getTodayWeatherFromServer,
  getWeatherForecastFromServer,
  getWeatherSpeechSummaryFromServer,
  resolveWeatherLocationFromServer,
  searchWeatherLocationsFromServer,
} from "@/features/weather/api.server";
import { USE_BFF_PROXY } from "@/lib/constants";
import type {
  WeatherLocation,
  WeatherLocationResolveApiResponse,
  WeatherLocationSearchApiResponse,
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

export function searchWeatherLocations(query: string) {
  const request = USE_BFF_PROXY
    ? searchWeatherLocationsFromServer(query)
    : searchWeatherLocationsFromApi(query);

  return request.then(async (response) => {
    const relevantLocations =
      response.success && response.data
        ? filterWeatherLocationsForQuery(query, response.data)
        : [];

    if (response.success && response.data) {
      if (relevantLocations.length > 0) {
        return {
          ...response,
          data: relevantLocations,
        };
      }
    }

    const fallbackLocations = await searchWeatherLocationsFromPlaces(query);
    if (fallbackLocations.length === 0) {
      return response.success
        ? {
            ...response,
            data: relevantLocations,
          }
        : response;
    }

    const fallbackResponse: WeatherLocationSearchApiResponse = {
      success: true,
      data: fallbackLocations,
      error: null,
    };
    return fallbackResponse;
  });
}

export function resolveWeatherLocation(query: string) {
  const request = USE_BFF_PROXY
    ? resolveWeatherLocationFromServer(query)
    : resolveWeatherLocationFromApi(query);

  return request.then(async (response) => {
    const relevantResolvedLocation =
      response.success &&
      response.data &&
      isWeatherLocationRelevantToQuery(query, response.data)
        ? response.data
        : null;

    if (relevantResolvedLocation) {
      return response;
    }

    const fallbackLocations = await searchWeatherLocationsFromPlaces(query);
    if (fallbackLocations.length === 1) {
      const fallbackResponse: WeatherLocationResolveApiResponse = {
        success: true,
        data: fallbackLocations[0],
        error: null,
      };
      return fallbackResponse;
    }

    return response.success
      ? {
          ...response,
          data: relevantResolvedLocation,
        }
      : response;
  });
}

export function getTodayWeather(params: TodayWeatherQuery) {
  return USE_BFF_PROXY
    ? getTodayWeatherFromServer(params)
    : getTodayWeatherFromApi(params);
}

export function getWeatherForecast(params: ForecastWeatherQuery) {
  return USE_BFF_PROXY
    ? getWeatherForecastFromServer(params)
    : getWeatherForecastFromApi(params);
}

export function getWeatherSpeechSummary(
  params: TodayWeatherQuery,
  traceId?: string,
) {
  return USE_BFF_PROXY
    ? getWeatherSpeechSummaryFromServer(params, traceId)
    : getWeatherSpeechSummaryFromApi(params, traceId);
}

async function searchWeatherLocationsFromPlaces(query: string) {
  const trimmed = query.trim();
  if (!trimmed) {
    return [] as WeatherLocation[];
  }

  try {
    const results = await searchPlacesByText(trimmed);
    return results
      .map((result) =>
        mapPlaceToWeatherLocation(
          result.name,
          result.address,
          result.lat,
          result.lng,
        ),
      )
      .filter((location): location is WeatherLocation => Boolean(location))
      .filter((location) =>
        isWeatherLocationRelevantToQuery(trimmed, location),
      );
  } catch {
    return [] as WeatherLocation[];
  }
}

function filterWeatherLocationsForQuery(
  query: string,
  locations: WeatherLocation[],
) {
  return locations.filter((location) =>
    isWeatherLocationRelevantToQuery(query, location),
  );
}

function isWeatherLocationRelevantToQuery(
  query: string,
  location: WeatherLocation,
) {
  const normalizedQuery = normalizeLookupText(query);
  if (normalizedQuery.length < 2) {
    return false;
  }

  const searchableLabels = [location.name, location.country]
    .map((value) => normalizeLookupText(value))
    .filter(Boolean);
  if (searchableLabels.length === 0) {
    return false;
  }

  if (
    searchableLabels.some(
      (label) =>
        label.includes(normalizedQuery) || normalizedQuery.includes(label),
    )
  ) {
    return true;
  }

  const queryTokens = extractLookupTokens(query);
  return (
    queryTokens.length >= 2 &&
    queryTokens.every((token) =>
      searchableLabels.some((label) => label.includes(token)),
    )
  );
}

function extractLookupTokens(value: string) {
  return value
    .split(/[\s()[\]{}·,._/\\-]+/g)
    .map((token) => normalizeLookupText(token))
    .filter((token) => token.length >= 2);
}

function normalizeLookupText(value: string | null | undefined) {
  return (value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[()[\]{}·,._/\\-]/g, "");
}

function mapPlaceToWeatherLocation(
  name: string,
  address: string,
  latitude: number,
  longitude: number,
): WeatherLocation | null {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }

  const country = inferCountryFromAddress(address);
  const location: WeatherLocation = {
    name: normalizeText(name),
    country,
    latitude,
    longitude,
    timezone: null,
  };
  return location;
}

function inferCountryFromAddress(address: string) {
  const normalized = normalizeText(address);
  if (!normalized) {
    return null;
  }

  const tokens = normalized
    .split(",")
    .map((token) => token.trim())
    .filter(Boolean);

  return tokens.at(-1) ?? null;
}

function normalizeText(value: string | null | undefined) {
  const normalized = value?.trim() ?? "";
  return normalized || null;
}
