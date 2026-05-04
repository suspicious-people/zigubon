import type { ChatAction } from "@/features/main/components/chatbot/chatbot.types";
import type { WeatherLocation } from "@/features/weather/types";
import type { InfoModalPayload } from "@/store/ui-store";

export function formatWeatherLocationLabel(location: WeatherLocation) {
  return location.name ?? location.country ?? "현재 위치";
}

export function buildWeatherModalPayload(
  location: WeatherLocation,
  query?: string | null,
): InfoModalPayload {
  return {
    weatherLocationName: query ?? null,
    weatherResolvedLocation: location,
    weatherHideSearch: true,
  };
}

export function buildWeatherClarifyActions(
  rawInput: string,
  locations: WeatherLocation[],
): ChatAction[] {
  const suffixMatch = rawInput.match(/(날씨|기온|온도|비|눈).*$/);
  const suffix = suffixMatch?.[0] ?? "날씨 알려줘";

  return locations.slice(0, 4).map((location) => ({
    kind: "follow-up-intent",
    label: formatWeatherLocationLabel(location),
    inputText: `${formatWeatherLocationLabel(location)} ${suffix}`.trim(),
  }));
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
