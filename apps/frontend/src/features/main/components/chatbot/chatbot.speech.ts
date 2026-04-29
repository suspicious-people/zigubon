import { PERSONALIZED_ISSUES_SCENARIO_DATA } from "@/features/main/components/modals/personalized-issues/personalized-issues.mock";
import { WORLD_TOP_ISSUES_SCENARIO_DATA } from "@/features/main/components/modals/world-top-issues/world-top-issues.mock";
import type { IssueData } from "@/features/main/components/globe.types";
import type { WeatherLocation, WeatherToday } from "@/features/weather/types";

function formatNumber(value: number, fractionDigits = 0) {
  return value.toFixed(fractionDigits);
}

function formatLocationLabel(location: WeatherLocation) {
  const name = location.name ?? "현재 위치";
  if (!location.country) {
    return name;
  }
  return `${name}, ${location.country}`;
}

export function buildGreetingSpeechText() {
  return "안녕하세요. 국가별 이슈와 날씨를 빠르게 안내해드릴게요.";
}

export function buildWeatherLookupSpeechText(location: WeatherLocation) {
  return `${formatLocationLabel(location)}의 오늘 날씨를 확인했습니다.`;
}

export function buildWeatherSpeechText(weather: WeatherToday) {
  const locationLabel = formatLocationLabel(weather.location);
  return `${locationLabel} 오늘 날씨는 ${weather.weather.label}입니다. 현재 기온은 ${formatNumber(weather.current.temperature, 1)}도, 체감 온도는 ${formatNumber(weather.current.apparentTemperature, 1)}도예요. 최고 ${formatNumber(weather.temperature.max, 1)}도, 최저 ${formatNumber(weather.temperature.min, 1)}도이고 강수 확률은 ${formatNumber(weather.precipitationProbability)}퍼센트입니다.`;
}

export function buildWorldTopIssueSpeechText() {
  const issues = WORLD_TOP_ISSUES_SCENARIO_DATA.success.issues;
  const topIssue = issues[0];

  if (!topIssue) {
    return "현재 표시할 주요 이슈가 없습니다. 잠시 후 다시 확인해 주세요.";
  }

  return `오늘 주요 이슈는 ${topIssue.title}입니다. ${topIssue.primaryCountry.name} 중심의 ${topIssue.category} 이슈이며, 영향도는 ${topIssue.impactScore}점입니다. 화면에서 총 ${issues.length}건을 확인할 수 있어요.`;
}

export function buildPersonalizedIssueSpeechText() {
  const issues = PERSONALIZED_ISSUES_SCENARIO_DATA.success.issues;
  const topIssue = issues[0];

  if (!topIssue) {
    return "현재 추천할 맞춤 이슈가 없습니다. 관심사를 설정하면 더 정확한 이슈를 안내해드릴게요.";
  }

  return `맞춤 이슈 중 가장 관련도가 높은 항목은 ${topIssue.title}입니다. ${topIssue.country.name}의 ${topIssue.category} 이슈이며, 관련도는 ${topIssue.relevanceScore}점입니다.`;
}

export function buildCountryIssueListSpeechText(
  countryName: string,
  issues: IssueData[],
) {
  const firstIssue = issues[0];
  if (!firstIssue) {
    return `${countryName}에서 현재 확인할 수 있는 이슈가 없습니다.`;
  }

  return `${countryName}의 주요 이슈 ${issues.length}건을 확인했습니다. 첫 번째 이슈는 ${firstIssue.title}입니다.`;
}

export function buildIssueOpenSpeechText(
  countryName: string,
  issue: IssueData,
  issueNumber: number,
) {
  return `${countryName}의 ${issueNumber}번 이슈, ${issue.title}를 확인했습니다. ${issue.summary}`;
}
