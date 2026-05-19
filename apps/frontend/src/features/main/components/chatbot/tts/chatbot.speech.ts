import type { WeatherLocation } from "@/features/weather/types";
import { formatKoreanOrdinalNumber } from "@/features/main/components/chatbot/intent/chatbot.ordinal";

function formatLocationLabel(location: WeatherLocation) {
  return location.name ?? location.country ?? "현재 위치";
}

export function buildGreetingSpeechText() {
  return "안녕하세요. 국가별 이슈와 날씨를 빠르게 안내해드릴게요.";
}

export function buildWeatherLookupSpeechText(location: WeatherLocation) {
  return `${formatLocationLabel(location)}의 오늘 날씨를 확인했습니다.`;
}

export function buildPersonalizedIssueSpeechText() {
  return "관심사와 관련도가 높은 맞춤 이슈를 준비했습니다.";
}

export function buildIssueOpenSpeechText(
  countryName: string,
  _issue: { title: string },
  issueNumber: number,
) {
  return `${countryName}의 ${formatKoreanOrdinalNumber(issueNumber)} 이슈를 열었습니다.`;
}
