export type WeatherDateRange = {
  from: Date;
  to: Date;
};

export function getTodayWeatherDateRange(now = new Date()): WeatherDateRange {
  const from = startOfLocalDay(now);
  const to = endOfLocalDay(now);

  return { from, to };
}

export function isWeatherDateInRange(
  date: Date,
  range?: WeatherDateRange,
) {
  if (!range) {
    return true;
  }

  const target = startOfLocalDay(date).getTime();
  const from = startOfLocalDay(range.from).getTime();
  const to = startOfLocalDay(range.to).getTime();

  return target >= from && target <= to;
}

export function isWeatherMonthInRange(
  date: Date,
  range?: WeatherDateRange,
) {
  if (!range) {
    return true;
  }

  const monthStart = new Date(date.getFullYear(), date.getMonth(), 1);
  const monthEnd = new Date(
    date.getFullYear(),
    date.getMonth() + 1,
    0,
    23,
    59,
    59,
    999,
  );

  return monthEnd >= startOfLocalDay(range.from) && monthStart <= range.to;
}

export function isWeatherYearInRange(
  year: number,
  range?: WeatherDateRange,
) {
  if (!range) {
    return true;
  }

  const yearStart = new Date(year, 0, 1);
  const yearEnd = new Date(year, 11, 31, 23, 59, 59, 999);

  return yearEnd >= startOfLocalDay(range.from) && yearStart <= range.to;
}

export function isWeatherYearSpanInRange(
  startYear: number,
  endYear: number,
  range?: WeatherDateRange,
) {
  if (!range) {
    return true;
  }

  const spanStart = new Date(startYear, 0, 1);
  const spanEnd = new Date(endYear, 11, 31, 23, 59, 59, 999);

  return spanEnd >= startOfLocalDay(range.from) && spanStart <= range.to;
}

export function clampWeatherDateToRange(
  date: Date,
  range?: WeatherDateRange,
) {
  if (!range) {
    return date;
  }

  if (date < range.from) {
    return new Date(range.from);
  }

  if (date > range.to) {
    return new Date(range.to);
  }

  return date;
}

function startOfLocalDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function endOfLocalDay(date: Date) {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    23,
    59,
    59,
    999,
  );
}
