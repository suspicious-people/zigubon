import type { ChatAction } from "@/features/main/components/chatbot/core/chatbot.types";
import type { ChatbotRecentWeatherContext } from "@/features/main/components/chatbot/core/chatbot.context";
import type { WeatherLocation } from "@/features/weather/types";
import { resolveWeatherDateRequest } from "@/features/weather/date-utils";
import type {
  InfoModalPayload,
  PendingMapLocationFocus,
} from "@/store/ui-store";

export function formatWeatherLocationLabel(location: WeatherLocation) {
  return location.name ?? location.country ?? "현재 위치";
}

export function buildWeatherModalPayload(
  location: WeatherLocation,
  query?: string | null,
  selectedDateKey?: string | null,
): InfoModalPayload {
  return {
    weatherLocationName: query ?? null,
    weatherResolvedLocation: location,
    weatherHideSearch: true,
    weatherSelectedDateKey: selectedDateKey ?? null,
  };
}

export function buildWeatherLocationFocus(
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

export function buildRecentWeatherContext({
  location,
  locationName,
  query,
  summaryText,
  viewedAt = new Date().toISOString(),
}: {
  location: WeatherLocation;
  locationName?: string | null;
  query?: string | null;
  summaryText?: string | null;
  viewedAt?: string;
}): ChatbotRecentWeatherContext {
  return {
    locationName:
      locationName?.trim() || location.name || location.country || "날씨 위치",
    query: query ?? null,
    location,
    summaryText: summaryText ?? null,
    viewedAt,
  };
}

export function buildWeatherClarifyActions(
  rawInput: string,
  locations: WeatherLocation[],
): ChatAction[] {
  const uniqueLocations = dedupeNearbyWeatherLocations(locations);
  const dateRequest = resolveWeatherDateRequest(rawInput);
  const labelCounts = uniqueLocations.reduce((counts, location) => {
    const label = formatWeatherLocationLabel(location);
    counts.set(label, (counts.get(label) ?? 0) + 1);
    return counts;
  }, new Map<string, number>());

  return uniqueLocations.slice(0, 4).map((location, index) => {
    const baseLabel = formatWeatherLocationLabel(location);
    return {
      kind: "weather-location-select",
      dateKey: dateRequest?.dateKey ?? null,
      dateLabel: dateRequest?.label ?? null,
      label: buildWeatherClarifyLabel(
        location,
        (labelCounts.get(baseLabel) ?? 0) > 1,
        index,
      ),
      query: rawInput,
      location,
    };
  });
}

export function resolveRepresentativeWeatherLocation(
  rawInput: string,
  locations: WeatherLocation[],
) {
  const uniqueLocations = dedupeNearbyWeatherLocations(locations);
  if (uniqueLocations.length === 0) {
    return null;
  }

  if (uniqueLocations.length === 1) {
    return uniqueLocations[0];
  }

  const rankedLocations = [...uniqueLocations].sort(
    (left, right) =>
      scoreWeatherLocationMatch(rawInput, right) -
      scoreWeatherLocationMatch(rawInput, left),
  );
  const representative = rankedLocations[0];
  const maxDistanceKm = Math.max(
    ...rankedLocations.map((location) =>
      getDistanceKm(representative, location),
    ),
  );

  if (
    maxDistanceKm <= 3 &&
    isSameWeatherSearchCluster(rawInput, rankedLocations)
  ) {
    return representative;
  }

  return null;
}

export function isCurrentLocationReference(value: string | null | undefined) {
  const normalized = value?.trim().replace(/\s+/g, "") ?? "";
  return (
    normalized === "여기" ||
    normalized === "여긴" ||
    normalized === "여기도" ||
    normalized === "여기요" ||
    normalized === "현재위치" ||
    normalized === "지금여기" ||
    normalized === "이곳" ||
    normalized === "이쪽"
  );
}

function buildWeatherClarifyLabel(
  location: WeatherLocation,
  hasDuplicateName: boolean,
  index: number,
) {
  const name = formatWeatherLocationLabel(location);
  const detail = [location.country, location.timezone]
    .filter((part): part is string => Boolean(part && part !== name))
    .join(" · ");

  if (detail) {
    return `${name} · ${detail}`;
  }

  if (hasDuplicateName) {
    return `${name} (${location.latitude.toFixed(2)}, ${location.longitude.toFixed(2)})`;
  }

  return index === 0 ? name : `${name} ${index + 1}`;
}

function dedupeNearbyWeatherLocations(locations: WeatherLocation[]) {
  const uniqueLocations: WeatherLocation[] = [];

  locations.forEach((location) => {
    const locationIdentityKey = getWeatherLocationIdentityKey(location);
    const duplicate = uniqueLocations.some((candidate) => {
      const candidateIdentityKey = getWeatherLocationIdentityKey(candidate);
      const hasSameDisplayIdentity =
        Boolean(locationIdentityKey) &&
        locationIdentityKey === candidateIdentityKey;

      return (
        hasSameDisplayIdentity ||
        (normalizeWeatherText(formatWeatherLocationLabel(candidate)) ===
          normalizeWeatherText(formatWeatherLocationLabel(location)) &&
          getDistanceKm(candidate, location) <= 0.2)
      );
    });

    if (!duplicate) {
      uniqueLocations.push(location);
    }
  });

  return uniqueLocations;
}

function getWeatherLocationIdentityKey(location: WeatherLocation) {
  const name = normalizeWeatherText(formatWeatherLocationLabel(location));
  const country = normalizeWeatherText(location.country);
  const timezone = normalizeWeatherText(location.timezone);

  if (!name || (!country && !timezone)) {
    return null;
  }

  return [name, country, timezone].join("|");
}

function isSameWeatherSearchCluster(
  rawInput: string,
  locations: WeatherLocation[],
) {
  const query = normalizeWeatherText(rawInput);
  if (!query) {
    return false;
  }

  const matchingLocationCount = locations.filter((location) => {
    const label = normalizeWeatherText(formatWeatherLocationLabel(location));
    const address = normalizeWeatherText(location.country);
    return (
      label.includes(query) || query.includes(label) || address.includes(query)
    );
  }).length;

  return matchingLocationCount >= Math.ceil(locations.length / 2);
}

function scoreWeatherLocationMatch(
  rawInput: string,
  location: WeatherLocation,
) {
  const query = normalizeWeatherText(rawInput);
  const label = normalizeWeatherText(formatWeatherLocationLabel(location));
  const address = normalizeWeatherText(location.country);
  let score = 0;

  if (label === query) {
    score += 100;
  } else if (label.startsWith(query)) {
    score += 70;
  } else if (label.includes(query)) {
    score += 55;
  } else if (query.includes(label)) {
    score += 35;
  }

  if (address.includes(query)) {
    score += 20;
  }

  score -= Math.min(label.length, 40) / 100;
  return score;
}

function normalizeWeatherText(value: string | null | undefined) {
  return (value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[()[\]{}·,._-]/g, "");
}

function getDistanceKm(left: WeatherLocation, right: WeatherLocation) {
  const earthRadiusKm = 6371;
  const latDistance = toRadians(right.latitude - left.latitude);
  const lonDistance = toRadians(right.longitude - left.longitude);
  const leftLat = toRadians(left.latitude);
  const rightLat = toRadians(right.latitude);
  const haversine =
    Math.sin(latDistance / 2) ** 2 +
    Math.cos(leftLat) * Math.cos(rightLat) * Math.sin(lonDistance / 2) ** 2;

  return (
    earthRadiusKm *
    2 *
    Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
  );
}

function toRadians(value: number) {
  return (value * Math.PI) / 180;
}
