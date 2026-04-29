import { PERSONALIZED_ISSUES_SCENARIO_DATA } from "@/features/main/components/modals/personalized-issues/personalized-issues.mock";
import { WORLD_TOP_ISSUES_SCENARIO_DATA } from "@/features/main/components/modals/world-top-issues/world-top-issues.mock";
import type { IssueData } from "@/features/main/components/globe.types";
import type { WeatherLocation } from "@/features/weather/types";

function formatLocationLabel(location: WeatherLocation) {
  return location.name ?? location.country ?? "현재 위치";
}

export function buildGreetingSpeechText() {
  return "안녕하세요. 국가별 이슈와 날씨를 빠르게 안내해드릴게요.";
}

export function buildWeatherLookupSpeechText(location: WeatherLocation) {
  return `${formatLocationLabel(location)}의 오늘 날씨를 확인했습니다.`;
}

export function buildWorldTopIssueSpeechText() {
  const issues = WORLD_TOP_ISSUES_SCENARIO_DATA.success.issues;
  const topIssue = issues[0];

  if (!topIssue) {
    return "현재 표시할 주요 이슈가 없습니다. 잠시 후 다시 확인해 주세요.";
  }

  return "오늘 주요 글로벌 이슈를 준비했습니다.";
}

export function buildPersonalizedIssueSpeechText() {
  const issues = PERSONALIZED_ISSUES_SCENARIO_DATA.success.issues;
  const topIssue = issues[0];

  if (!topIssue) {
    return "현재 추천할 맞춤 이슈가 없습니다. 관심사를 설정하면 더 정확한 이슈를 안내해드릴게요.";
  }

  return "관심사와 관련도가 높은 맞춤 이슈를 준비했습니다.";
}

export function buildCountryIssueListSpeechText(
  countryName: string,
  issues: IssueData[],
) {
  const firstIssue = issues[0];
  if (!firstIssue) {
    return `${countryName}에서 현재 확인할 수 있는 이슈가 없습니다.`;
  }

  return `${countryName}의 주요 이슈 ${issues.length}건을 확인했습니다.`;
}

export function buildIssueOpenSpeechText(
  countryName: string,
  _issue: IssueData,
  issueNumber: number,
) {
  return `${countryName}의 ${issueNumber}번 이슈를 열었습니다.`;
}
