export const FORECAST_PAST_DAYS = 1;
export const FORECAST_FUTURE_DAYS = 7;

export type WeatherDateRequest = {
  dateKey: string;
  label: string;
  offsetDays: number;
};

export const WEATHER_DATE_TEXT_REGEX =
  /(다음\s*주|내주|내일|모레|글피|어제|어저께|오늘|지금|현재)/;

export function addLocalDays(date: Date, days: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

export function formatLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseLocalDateKey(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  if (!year || !month || !day) {
    return null;
  }

  return new Date(year, month - 1, day);
}

export function getForecastDateKeys(now = new Date()) {
  const dates: string[] = [];
  for (let offset = -FORECAST_PAST_DAYS; offset <= FORECAST_FUTURE_DAYS; offset++) {
    dates.push(formatLocalDateKey(addLocalDays(now, offset)));
  }
  return dates;
}

export function getDateOffsetFromToday(dateKey: string, now = new Date()) {
  const date = parseLocalDateKey(dateKey);
  if (!date) {
    return null;
  }

  const today = parseLocalDateKey(formatLocalDateKey(now));
  if (!today) {
    return null;
  }

  return Math.round((date.getTime() - today.getTime()) / 86_400_000);
}

export function formatForecastDateLabel(dateKey: string) {
  const offset = getDateOffsetFromToday(dateKey);
  if (offset === -1) return "어제";
  if (offset === 0) return "오늘";
  if (offset === 1) return "내일";

  const date = parseLocalDateKey(dateKey);
  if (!date) {
    return dateKey;
  }

  return new Intl.DateTimeFormat("ko-KR", {
    month: "numeric",
    day: "numeric",
    weekday: "short",
  }).format(date);
}

export function formatForecastDateTitle(dateKey: string) {
  const date = parseLocalDateKey(dateKey);
  if (!date) {
    return dateKey;
  }

  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(date);
}

export function resolveWeatherDateRequest(input: string): WeatherDateRequest | null {
  const compactInput = input.replace(/\s+/g, "");
  let offsetDays: number | null = null;

  if (/(다음주|내주)/.test(compactInput)) {
    offsetDays = 7;
  } else if (/글피/.test(compactInput)) {
    offsetDays = 3;
  } else if (/모레/.test(compactInput)) {
    offsetDays = 2;
  } else if (/내일/.test(compactInput)) {
    offsetDays = 1;
  } else if (/(어제|어저께)/.test(compactInput)) {
    offsetDays = -1;
  } else if (/(오늘|지금|현재)/.test(compactInput)) {
    offsetDays = 0;
  }

  if (offsetDays === null) {
    return null;
  }

  const dateKey = formatLocalDateKey(addLocalDays(new Date(), offsetDays));
  return {
    dateKey,
    label: formatForecastDateLabel(dateKey),
    offsetDays,
  };
}

export function stripWeatherDateText(input: string) {
  return input
    .replace(WEATHER_DATE_TEXT_REGEX, " ")
    .replace(/\s+/g, " ")
    .trim();
}
