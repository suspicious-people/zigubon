"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  CalendarDays,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  ChevronLeft,
  ChevronRight,
  Droplets,
  ArrowDown,
  ArrowUp,
  MapPin,
  Search,
  Sun,
  Sunrise,
  Sunset,
  Umbrella,
} from "lucide-react";
import { Button } from "@/components/ui/action/button";
import { Spinner } from "@/components/ui/display/spinner";
import { Input } from "@/components/ui/form/input";
import {
  getWeatherForecast,
  resolveWeatherLocation,
  searchWeatherLocations,
} from "@/features/weather/service";
import type {
  DailyForecast,
  HourlyForecast,
  WeatherForecast,
  WeatherLocation,
  WeatherStatus,
} from "@/features/weather/types";
import {
  formatForecastDateLabel,
  formatForecastDateTitle,
  formatLocalDateKey,
  getDateOffsetFromToday,
  getForecastDateKeys,
} from "@/features/weather/date-utils";
import { cn } from "@/lib/utils";
import {
  modalInteractivePanelClassName,
  modalPanelClassName,
} from "@/components/ui/overlay/modal-styles";

const SEARCH_DEBOUNCE_MS = 350;
const HOURLY_FORECAST_ITEMS_PER_DAY = 24;
const HOURLY_TIME_REGEX = /T([01]\d|2[0-3]):[0-5]\d/;
const DETAIL_NUMBER_FORMAT = new Intl.NumberFormat("ko-KR", {
  maximumFractionDigits: 1,
});

const WEATHER_ICON_MAP = {
  sun: Sun,
  cloud: Cloud,
  "cloud-fog": CloudFog,
  "cloud-rain": CloudRain,
  "cloud-snow": CloudSnow,
  "cloud-lightning": CloudLightning,
} as const;

const WEATHER_ICON_COLOR_MAP = {
  sun: "text-amber-300 drop-shadow-[0_0_10px_rgba(252,211,77,0.35)]",
  cloud: "text-slate-200 drop-shadow-[0_0_10px_rgba(226,232,240,0.22)]",
  "cloud-fog": "text-cyan-100 drop-shadow-[0_0_10px_rgba(165,243,252,0.25)]",
  "cloud-rain": "text-sky-300 drop-shadow-[0_0_10px_rgba(125,211,252,0.35)]",
  "cloud-snow": "text-blue-100 drop-shadow-[0_0_10px_rgba(219,234,254,0.35)]",
  "cloud-lightning":
    "text-violet-300 drop-shadow-[0_0_10px_rgba(196,181,253,0.4)]",
} as const;

function parseApiErrorMessage(raw: unknown, fallback: string) {
  if (!(raw instanceof Error)) {
    return fallback;
  }

  try {
    const parsed = JSON.parse(raw.message) as {
      error?: { message?: string };
      message?: string;
    };
    if (parsed?.error?.message) {
      return parsed.error.message;
    }
    if (parsed?.message) {
      return parsed.message;
    }
  } catch {
    // keep default path
  }

  return raw.message || fallback;
}

function formatLocationLabel(location: WeatherLocation) {
  return location.name ?? location.country ?? "현재 위치";
}

function formatTemperature(value: number, digits = 1) {
  return `${value.toFixed(digits)}°C`;
}

function formatProbability(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value)
    ? value.toFixed(0)
    : "--";
}

function formatHourlyTimeLabel(time: string | null) {
  const hourValue = getHourlyForecastHour(time);
  if (hourValue === null) {
    return "--";
  }

  return `${hourValue.toString().padStart(2, "0")}시`;
}

function filterHourlyForecastByDate(
  hourlyForecast: HourlyForecast[],
  dateKey: string,
) {
  return hourlyForecast.filter((item) => item.time?.startsWith(dateKey));
}

function getHourlyForecastHour(time: string | null) {
  const hourText = time?.match(HOURLY_TIME_REGEX)?.[1];
  if (!hourText) {
    return null;
  }

  const hourValue = Number(hourText);
  return hourValue >= 0 && hourValue <= 23 ? hourValue : null;
}

function getDateKeyInTimeZone(date: Date, timezone: string | null | undefined) {
  if (!timezone) {
    return formatLocalDateKey(date);
  }

  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      day: "2-digit",
      month: "2-digit",
      timeZone: timezone,
      year: "numeric",
    }).formatToParts(date);
    const year = parts.find((part) => part.type === "year")?.value;
    const month = parts.find((part) => part.type === "month")?.value;
    const day = parts.find((part) => part.type === "day")?.value;

    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fall back to the browser timezone when the API returns an invalid zone.
  }

  return formatLocalDateKey(date);
}

function getHourInTimeZone(date: Date, timezone: string | null | undefined) {
  if (!timezone) {
    return date.getHours();
  }

  try {
    const hourText = new Intl.DateTimeFormat("en-US", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: timezone,
    }).format(date);
    const hourValue = Number(hourText);
    if (Number.isInteger(hourValue) && hourValue >= 0 && hourValue <= 23) {
      return hourValue;
    }
  } catch {
    // Fall back to the browser timezone when the API returns an invalid zone.
  }

  return date.getHours();
}

function formatSunTime(time: string | null, timezone: string | null) {
  if (!time) {
    return "정보 없음";
  }

  const date = new Date(time);
  if (Number.isNaN(date.getTime())) {
    return time;
  }

  try {
    return new Intl.DateTimeFormat("ko-KR", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: timezone ?? undefined,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("ko-KR", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
  }
}

function resolveWeatherIcon(iconKey: string) {
  return WEATHER_ICON_MAP[iconKey as keyof typeof WEATHER_ICON_MAP] ?? Cloud;
}

function resolveWeatherIconColor(iconKey: string) {
  return (
    WEATHER_ICON_COLOR_MAP[iconKey as keyof typeof WEATHER_ICON_COLOR_MAP] ??
    WEATHER_ICON_COLOR_MAP.cloud
  );
}

function isObservedAtDaytime(
  forecast: WeatherForecast,
  selectedDaily: DailyForecast,
) {
  const offset = getDateOffsetFromToday(selectedDaily.date);
  if (offset !== 0) {
    return true;
  }

  const observedAt = forecast.current.observedAt;
  const sunrise = selectedDaily.sunTimes?.sunrise;
  const sunset = selectedDaily.sunTimes?.sunset;

  if (!observedAt || !sunrise || !sunset) {
    return true;
  }

  const observedTime = new Date(observedAt).getTime();
  const sunriseTime = new Date(sunrise).getTime();
  const sunsetTime = new Date(sunset).getTime();

  if (
    Number.isNaN(observedTime) ||
    Number.isNaN(sunriseTime) ||
    Number.isNaN(sunsetTime)
  ) {
    return true;
  }

  return observedTime >= sunriseTime && observedTime < sunsetTime;
}

function getObservedTimeBackgroundClassName(
  forecast: WeatherForecast,
  selectedDaily: DailyForecast,
) {
  return isObservedAtDaytime(forecast, selectedDaily)
    ? "border-sky-100/25 bg-[radial-gradient(circle_at_82%_18%,rgba(253,224,71,0.24),transparent_26%),radial-gradient(circle_at_20%_76%,rgba(255,255,255,0.11),transparent_34%),linear-gradient(135deg,rgba(30,64,120,0.72),rgba(14,165,233,0.32)_48%,rgba(125,211,252,0.2))]"
    : "border-indigo-200/20 bg-[radial-gradient(circle_at_82%_18%,rgba(219,234,254,0.18),transparent_23%),radial-gradient(circle_at_24%_34%,rgba(196,181,253,0.12),transparent_2px),radial-gradient(circle_at_36%_72%,rgba(224,231,255,0.12),transparent_1.5px),linear-gradient(135deg,rgba(8,18,42,0.92),rgba(30,27,75,0.52)_52%,rgba(67,56,202,0.26))]";
}

function WeatherIconBadge({
  status,
  className = "size-5",
}: {
  status: WeatherStatus;
  className?: string;
}) {
  const Icon = resolveWeatherIcon(status.icon);
  return (
    <Icon className={cn(className, resolveWeatherIconColor(status.icon))} />
  );
}

type WeatherModalContentProps = {
  initialQuery?: string;
  initialLocation?: WeatherLocation | null;
  initialDateKey?: string | null;
  hideSearch?: boolean;
};

export default function WeatherModalContent({
  initialDateKey = null,
  initialQuery = "",
  initialLocation = null,
  hideSearch = false,
}: WeatherModalContentProps) {
  const [query, setQuery] = useState(initialQuery.trim());
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery.trim());
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [locations, setLocations] = useState<WeatherLocation[]>([]);
  const [selectedLocation, setSelectedLocation] =
    useState<WeatherLocation | null>(initialLocation);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [forecast, setForecast] = useState<WeatherForecast | null>(null);
  const [selectedDateKey, setSelectedDateKey] = useState(
    () =>
      initialDateKey ??
      getDateKeyInTimeZone(new Date(), initialLocation?.timezone),
  );
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [aliasResolvingQuery, setAliasResolvingQuery] = useState(
    initialQuery.trim(),
  );
  const currentHourlyForecastRef = useRef<HTMLDivElement | null>(null);
  const currentDateKey = formatLocalDateKey(currentDate);
  const forecastDateKeys = useMemo(
    () => getForecastDateKeys(new Date(`${currentDateKey}T00:00:00`)),
    [currentDateKey],
  );

  useEffect(() => {
    const timerId = window.setInterval(() => {
      setCurrentDate(new Date());
    }, 60_000);

    return () => {
      window.clearInterval(timerId);
    };
  }, []);

  useEffect(() => {
    const trimmedInitialQuery = initialQuery.trim();
    setQuery(trimmedInitialQuery);
    setDebouncedQuery(trimmedInitialQuery);
    setAliasResolvingQuery(trimmedInitialQuery);
    setSearchError(null);
    setSelectedLocation(initialLocation);
    setWeatherError(null);
    setForecast(null);
    setSelectedDateKey(
      initialDateKey ??
        getDateKeyInTimeZone(new Date(), initialLocation?.timezone),
    );
  }, [initialDateKey, initialLocation, initialQuery]);

  useEffect(() => {
    if (!initialLocation) {
      return;
    }

    void loadWeatherForLocation(
      initialLocation,
      initialQuery.trim() || undefined,
    );
  }, [initialDateKey, initialLocation, initialQuery]);

  async function loadWeatherForLocation(
    location: WeatherLocation,
    searchQueryOverride?: string,
  ) {
    const fallbackQuery = query.trim();
    const normalizedSearchQuery =
      searchQueryOverride ?? (fallbackQuery || undefined);

    setSelectedLocation(location);
    setForecast(null);
    setWeatherError(null);
    setWeatherLoading(true);

    try {
      const response = await getWeatherForecast({
        latitude: location.latitude,
        longitude: location.longitude,
        searchQuery: normalizedSearchQuery,
        locationName: location.name ?? undefined,
        country: location.country ?? undefined,
        timezone: location.timezone ?? undefined,
        startDate: forecastDateKeys[0],
        endDate: forecastDateKeys[forecastDateKeys.length - 1],
      });

      if (!response.success || !response.data) {
        setWeatherError(response.error?.message ?? "날씨 조회에 실패했습니다.");
        return;
      }
      const todayKey =
        initialDateKey ??
        getDateKeyInTimeZone(new Date(), response.data.location.timezone);
      const nextSelectedDateKey = response.data.dailyForecast.some(
        (item) => item.date === todayKey,
      )
        ? todayKey
        : response.data.dailyForecast[0]?.date;

      setForecast(response.data);
      if (nextSelectedDateKey) {
        setSelectedDateKey(nextSelectedDateKey);
      }
    } catch (error) {
      setWeatherError(
        parseApiErrorMessage(error, "날씨 조회 중 오류가 발생했습니다."),
      );
    } finally {
      setWeatherLoading(false);
    }
  }

  useEffect(() => {
    if (hideSearch) {
      return;
    }

    const timerId = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [hideSearch, query]);

  useEffect(() => {
    if (hideSearch) {
      return;
    }

    if (!debouncedQuery) {
      setLocations([]);
      setSearchError(null);
      setSearchLoading(false);
      setAliasResolvingQuery("");
      return;
    }

    if (aliasResolvingQuery && aliasResolvingQuery === debouncedQuery) {
      setLocations([]);
      setSearchError(null);
      setSearchLoading(true);
      return;
    }

    let alive = true;
    setSearchLoading(true);
    setSearchError(null);

    searchWeatherLocations(debouncedQuery)
      .then((response) => {
        if (!alive) return;
        if (!response.success) {
          setSearchError(
            response.error?.message ?? "지역 검색에 실패했습니다.",
          );
          setLocations([]);
          return;
        }
        setLocations(response.data ?? []);
      })
      .catch((error: unknown) => {
        if (!alive) return;
        setSearchError(
          parseApiErrorMessage(error, "지역 검색 중 오류가 발생했습니다."),
        );
        setLocations([]);
      })
      .finally(() => {
        if (!alive) return;
        setSearchLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [aliasResolvingQuery, debouncedQuery, hideSearch]);

  useEffect(() => {
    if (hideSearch) {
      return;
    }

    if (!aliasResolvingQuery) {
      return;
    }

    let alive = true;
    setSearchLoading(true);
    setSearchError(null);

    resolveWeatherLocation(aliasResolvingQuery)
      .then((response) => {
        if (!alive) return;

        if (!response.success) {
          setAliasResolvingQuery("");
          setSearchError(
            response.error?.message ?? "지역 자동 연결 확인에 실패했습니다.",
          );
          return;
        }

        if (!response.data) {
          setAliasResolvingQuery("");
          return;
        }

        setLocations([]);
        void loadWeatherForLocation(response.data, aliasResolvingQuery);
      })
      .catch((error: unknown) => {
        if (!alive) return;
        setAliasResolvingQuery("");
        setSearchError(
          parseApiErrorMessage(error, "지역 자동 연결 중 오류가 발생했습니다."),
        );
      })
      .finally(() => {
        if (!alive) return;
        setSearchLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [aliasResolvingQuery, hideSearch]);

  const handleSelectLocation = async (location: WeatherLocation) => {
    setAliasResolvingQuery("");
    await loadWeatherForLocation(location);
  };

  const selectedDailyForecast = useMemo(() => {
    if (!forecast?.dailyForecast.length) {
      return null;
    }

    return (
      forecast.dailyForecast.find((item) => item.date === selectedDateKey) ??
      forecast.dailyForecast[0]
    );
  }, [forecast, selectedDateKey]);

  const selectedDateIndex = selectedDailyForecast
    ? forecastDateKeys.indexOf(selectedDailyForecast.date)
    : -1;
  const canMovePreviousDate = selectedDateIndex > 0;
  const canMoveNextDate =
    selectedDateIndex >= 0 && selectedDateIndex < forecastDateKeys.length - 1;
  const forecastTimezone = forecast?.location.timezone ?? null;
  const currentForecastDateKey = getDateKeyInTimeZone(
    currentDate,
    forecastTimezone,
  );
  const isSelectedDateToday = selectedDailyForecast
    ? selectedDailyForecast.date === currentForecastDateKey
    : false;
  const currentHour = getHourInTimeZone(currentDate, forecastTimezone);
  const hourlyForecast = useMemo(() => {
    if (!forecast || !selectedDailyForecast) {
      return [];
    }

    return filterHourlyForecastByDate(
      forecast.hourlyForecast ?? [],
      selectedDailyForecast.date,
    ).slice(0, HOURLY_FORECAST_ITEMS_PER_DAY);
  }, [forecast, selectedDailyForecast]);
  const currentHourlyForecastIndex = isSelectedDateToday
    ? hourlyForecast.findIndex(
        (hourlyItem) => getHourlyForecastHour(hourlyItem.time) === currentHour,
      )
    : -1;

  useEffect(() => {
    if (currentHourlyForecastIndex < 0) {
      return;
    }

    currentHourlyForecastRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "start",
    });
  }, [currentHourlyForecastIndex, forecast?.location.latitude, forecast?.location.longitude]);

  const handleMoveDate = (direction: -1 | 1) => {
    if (selectedDateIndex < 0) {
      return;
    }

    const nextDateKey = forecastDateKeys[selectedDateIndex + direction];
    if (nextDateKey) {
      setSelectedDateKey(nextDateKey);
    }
  };

  return (
    <div className="space-y-3 text-white">
      {!hideSearch ? (
        <section className={cn(modalPanelClassName, "space-y-2 p-3")}>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="도시 검색"
              className="h-9 border-white/14 bg-white/[0.06] pl-9 text-sm text-card-foreground placeholder:text-muted-foreground/70 focus-visible:ring-ring/45"
            />
          </div>

          {searchLoading ? (
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Spinner className="size-3.5" />
              지역을 찾는 중입니다.
            </div>
          ) : null}
          {searchError ? (
            <p className="text-xs leading-relaxed text-rose-300">
              {searchError}
            </p>
          ) : null}
          {debouncedQuery &&
          !searchLoading &&
          !searchError &&
          locations.length === 0 ? (
            <p className="text-xs leading-relaxed text-white/72">
              검색 결과가 없습니다. 더 구체적인 지역명으로 다시 시도해 주세요.
            </p>
          ) : null}

          {locations.length > 0 ? (
            <div className="themed-scrollbar max-h-32 space-y-1.5 overflow-y-auto pr-1">
              {locations.map((location) => {
                const isSelected =
                  selectedLocation &&
                  selectedLocation.latitude === location.latitude &&
                  selectedLocation.longitude === location.longitude;
                return (
                  <Button
                    key={`${location.latitude}:${location.longitude}:${location.name ?? "unknown"}`}
                    type="button"
                    variant={isSelected ? "secondary" : "outline"}
                    className="h-auto w-full justify-start gap-2 rounded-lg border-white/14 bg-white/[0.06] px-2.5 py-2 text-left text-xs font-medium text-card-foreground hover:bg-white/12"
                    onClick={() => handleSelectLocation(location)}
                  >
                    <MapPin className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 truncate">
                      {formatLocationLabel(location)}
                    </span>
                  </Button>
                );
              })}
            </div>
          ) : null}
        </section>
      ) : searchError ? (
        <section className="rounded-xl border border-rose-300/20 bg-rose-950/20 p-3">
          <p className="text-xs leading-relaxed text-rose-200">{searchError}</p>
        </section>
      ) : null}

      <section className={cn(modalPanelClassName, "rounded-2xl p-3")}>
        {!selectedLocation && !weatherLoading && !forecast ? (
          <p className="text-sm text-white/65">지역을 선택해 주세요.</p>
        ) : null}

        {weatherLoading ? (
          <div className="flex items-center gap-2 text-sm text-white/70">
            <Spinner className="size-4" />
            날씨 예보를 불러오는 중입니다.
          </div>
        ) : null}

        {weatherError ? (
          <p className="text-sm leading-relaxed text-rose-300">
            {weatherError}
          </p>
        ) : null}

        {forecast && selectedDailyForecast ? (
          <div className="space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-8 shrink-0 rounded-full border-white/14 bg-white/[0.06] text-card-foreground hover:bg-white/12 disabled:opacity-35"
                  disabled={!canMovePreviousDate}
                  onClick={() => handleMoveDate(-1)}
                  aria-label="이전 날짜"
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <div className="min-w-0 text-center">
                  <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                    <CalendarDays className="size-3.5" />
                    <span>
                      {formatForecastDateLabel(selectedDailyForecast.date)}
                    </span>
                  </div>
                  <p className="truncate text-sm font-bold text-white">
                    {formatForecastDateTitle(selectedDailyForecast.date)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-8 shrink-0 rounded-full border-white/14 bg-white/[0.06] text-card-foreground hover:bg-white/12 disabled:opacity-35"
                  disabled={!canMoveNextDate}
                  onClick={() => handleMoveDate(1)}
                  aria-label="다음 날짜"
                >
                  <ChevronRight className="size-4" />
                </Button>
              </div>

              <div className="themed-scrollbar flex gap-1.5 overflow-x-auto px-0.5 pt-1 pb-1">
                {forecastDateKeys.map((dateKey) => {
                  const isSelected = selectedDailyForecast.date === dateKey;
                  return (
                    <Button
                      key={dateKey}
                      type="button"
                      variant={isSelected ? "secondary" : "outline"}
                      className={cn(
                        "h-8 min-w-14 rounded-full px-2 text-xs font-bold text-white hover:translate-y-0",
                        isSelected
                          ? "border-primary/55 bg-primary/25 shadow-[0_0_0_1px_rgba(186,230,253,0.18),0_8px_22px_rgba(2,6,23,0.18)] hover:bg-primary/30"
                          : "border-white/14 bg-white/[0.06] hover:bg-white/12",
                      )}
                      onClick={() => setSelectedDateKey(dateKey)}
                    >
                      {formatForecastDateLabel(dateKey)}
                    </Button>
                  );
                })}
              </div>
            </div>

            <div
              className={cn(
                "rounded-2xl border p-3 transition-colors duration-300",
                getObservedTimeBackgroundClassName(
                  forecast,
                  selectedDailyForecast,
                ),
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-100/85">
                    <MapPin className="size-3.5" />
                    <span className="truncate">
                      {formatLocationLabel(forecast.location)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-end gap-2">
                    <p className="text-3xl font-semibold leading-none text-white">
                      {formatTemperature(
                        isSelectedDateToday
                          ? forecast.current.temperature
                          : selectedDailyForecast.temperature.max,
                        0,
                      )}
                    </p>
                    <p className="pb-1 text-sm font-semibold text-white/80">
                      {isSelectedDateToday
                        ? `체감 ${formatTemperature(
                            forecast.current.apparentTemperature,
                            0,
                          )}`
                        : `최저 ${formatTemperature(
                            selectedDailyForecast.temperature.min,
                            0,
                          )}`}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 rounded-2xl border border-white/16 bg-white/[0.08] px-3 py-1.5 text-center shadow-sm shadow-black/20">
                  <WeatherIconBadge
                    status={selectedDailyForecast.weather}
                    className="mx-auto size-7 text-sky-50"
                  />
                  <p className="mt-1 max-w-20 truncate text-sm font-bold text-white">
                    {selectedDailyForecast.weather.label}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div
                className={cn(
                  modalInteractivePanelClassName,
                  "flex min-h-16 flex-col justify-center p-2 shadow-sm shadow-black/10",
                )}
              >
                <p className="text-[11px] font-semibold text-white/70">
                  최고 / 최저
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-white">
                  <span className="inline-flex items-center gap-0.5">
                    <ArrowUp className="size-3.5 text-rose-200" />
                    {formatTemperature(
                      selectedDailyForecast.temperature.max,
                      0,
                    )}
                  </span>
                  <span className="text-white/45">/</span>
                  <span className="inline-flex items-center gap-0.5">
                    <ArrowDown className="size-3.5 text-sky-200" />
                    {formatTemperature(
                      selectedDailyForecast.temperature.min,
                      0,
                    )}
                  </span>
                </div>
              </div>
              <WeatherMetric
                icon={<Umbrella className="size-4 text-sky-300" />}
                label="강수확률"
                value={`${DETAIL_NUMBER_FORMAT.format(
                  selectedDailyForecast.precipitationProbability,
                )}%`}
              />
              <WeatherMetric
                icon={<Sunrise className="size-4 text-orange-200" />}
                label="일출"
                value={formatSunTime(
                  selectedDailyForecast.sunTimes?.sunrise ?? null,
                  forecast.location.timezone,
                )}
              />
              <WeatherMetric
                icon={<Sunset className="size-4 text-violet-200" />}
                label="일몰"
                value={formatSunTime(
                  selectedDailyForecast.sunTimes?.sunset ?? null,
                  forecast.location.timezone,
                )}
              />
            </div>

            {hourlyForecast.length > 0 ? (
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold text-white">시간별 예보</p>
                  <p className="text-[11px] font-semibold text-white/60">
                    선택 날짜 기준
                  </p>
                </div>
                <div className="themed-scrollbar flex gap-2 overflow-x-auto pb-2">
                  {hourlyForecast.map((hourlyItem, index) => {
                    const isCurrentHour = index === currentHourlyForecastIndex;

                    return (
                      <div
                        ref={isCurrentHour ? currentHourlyForecastRef : null}
                        key={`${hourlyItem.time ?? "unknown"}:${index}`}
                        aria-current={isCurrentHour ? "time" : undefined}
                        className={cn(
                          modalInteractivePanelClassName,
                          "min-w-16 px-2 py-1.5 text-center transition-colors",
                          isCurrentHour &&
                            "border-sky-300/85 bg-sky-300/15 shadow-[0_0_0_1px_rgba(125,211,252,0.35),0_0_22px_rgba(14,165,233,0.22)] hover:border-sky-300/85 hover:bg-sky-300/15",
                        )}
                      >
                        <p
                          className={cn(
                            "text-[11px] font-semibold text-white/72",
                            isCurrentHour && "text-sky-50",
                          )}
                        >
                          {formatHourlyTimeLabel(hourlyItem.time)}
                        </p>
                        <WeatherIconBadge
                          status={hourlyItem.weather}
                          className="mx-auto mt-1 size-[18px] text-sky-50"
                        />
                        <p className="mt-0.5 text-sm font-semibold text-white">
                          {formatTemperature(hourlyItem.temperature, 0)}
                        </p>
                        <div className="mt-0.5 flex items-center justify-center gap-0.5 text-[11px] font-semibold text-sky-100/85">
                          <Droplets className="size-3" />
                          {formatProbability(
                            hourlyItem.precipitationProbability,
                          )}
                          %
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}

function WeatherMetric({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div
      className={cn(
        modalInteractivePanelClassName,
        "flex min-h-16 items-center gap-2 px-2 py-1.5 shadow-sm shadow-black/10",
      )}
    >
      <div className="shrink-0">{icon}</div>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-white/68">{label}</p>
        <p className="truncate text-sm font-bold text-white">{value}</p>
      </div>
    </div>
  );
}
