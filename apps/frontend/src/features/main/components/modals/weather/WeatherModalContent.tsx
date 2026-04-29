"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Droplets,
  MapPin,
  Sun,
  Sunrise,
  Sunset,
  Thermometer,
  Wind,
} from "lucide-react";
import { Button } from "@/components/ui/action/button";
import { Spinner } from "@/components/ui/display/spinner";
import { Input } from "@/components/ui/form/input";
import {
  getTodayWeather,
  resolveWeatherLocation,
  searchWeatherLocations,
} from "@/features/weather/service";
import {
  HourlyForecast,
  WeatherLocation,
  WeatherToday,
} from "@/features/weather/types";

const SEARCH_DEBOUNCE_MS = 350;

const WEATHER_ICON_MAP = {
  sun: Sun,
  cloud: Cloud,
  "cloud-fog": CloudFog,
  "cloud-rain": CloudRain,
  "cloud-snow": CloudSnow,
  "cloud-lightning": CloudLightning,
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
  const name = location.name ?? "현재 위치";
  if (!location.country) {
    return name;
  }
  return `${name}, ${location.country}`;
}

function formatTemperature(value: number) {
  return `${value.toFixed(1)}°C`;
}

function formatObservedAt(observedAt: string | null, timezone: string | null) {
  if (!observedAt) {
    return "관측 시간 정보 없음";
  }

  const date = new Date(observedAt);
  if (Number.isNaN(date.getTime())) {
    return observedAt;
  }

  try {
    return new Intl.DateTimeFormat("ko-KR", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: timezone ?? undefined,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("ko-KR", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
  }
}

function formatHourlyTimeLabel(time: string | null) {
  if (!time || !time.includes("T")) {
    return "--";
  }
  const hourValue = Number(time.split("T")[1]?.slice(0, 2));
  if (!Number.isFinite(hourValue)) {
    return "--";
  }
  const period = hourValue < 12 ? "오전" : "오후";
  const normalized = hourValue % 12 === 0 ? 12 : hourValue % 12;
  return `${period} ${normalized}시`;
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

function buildHourlyChartData(items: HourlyForecast[]) {
  if (items.length === 0) {
    return {
      svgWidth: 0,
      points: "",
      circles: [] as Array<{ x: number; y: number }>,
    };
  }

  const stepX = 74;
  const offsetX = 20;
  const topY = 10;
  const chartHeight = 34;

  const temperatures = items.map((item) => item.temperature);
  const minTemperature = Math.min(...temperatures);
  const maxTemperature = Math.max(...temperatures);
  const range = Math.max(1, maxTemperature - minTemperature);

  const circles = items.map((item, index) => {
    const x = offsetX + index * stepX;
    const y =
      topY + ((maxTemperature - item.temperature) / range) * chartHeight;
    return { x, y };
  });

  return {
    svgWidth: offsetX * 2 + (items.length - 1) * stepX,
    points: circles.map((point) => `${point.x},${point.y}`).join(" "),
    circles,
  };
}

function resolveWeatherIcon(iconKey: string) {
  return WEATHER_ICON_MAP[iconKey as keyof typeof WEATHER_ICON_MAP] ?? Cloud;
}

type WeatherModalContentProps = {
  initialQuery?: string;
  initialLocation?: WeatherLocation | null;
  hideSearch?: boolean;
};

export default function WeatherModalContent({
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
  const [weather, setWeather] = useState<WeatherToday | null>(null);
  const [aliasResolvingQuery, setAliasResolvingQuery] = useState(
    initialQuery.trim(),
  );

  useEffect(() => {
    const trimmedInitialQuery = initialQuery.trim();
    setQuery(trimmedInitialQuery);
    setDebouncedQuery(trimmedInitialQuery);
    setAliasResolvingQuery(trimmedInitialQuery);
    setSearchError(null);
    setSelectedLocation(initialLocation);
    setWeatherError(null);
    setWeather(null);
  }, [initialLocation, initialQuery]);

  useEffect(() => {
    if (!initialLocation) {
      return;
    }

    void loadWeatherForLocation(
      initialLocation,
      initialQuery.trim() || undefined,
    );
  }, [initialLocation, initialQuery]);

  async function loadWeatherForLocation(
    location: WeatherLocation,
    searchQueryOverride?: string,
  ) {
    const fallbackQuery = query.trim();
    const normalizedSearchQuery =
      searchQueryOverride ?? (fallbackQuery || undefined);

    setSelectedLocation(location);
    setWeather(null);
    setWeatherError(null);
    setWeatherLoading(true);

    try {
      const response = await getTodayWeather({
        latitude: location.latitude,
        longitude: location.longitude,
        searchQuery: normalizedSearchQuery,
        locationName: location.name ?? undefined,
        country: location.country ?? undefined,
        timezone: location.timezone ?? undefined,
      });

      if (!response.success || !response.data) {
        setWeatherError(response.error?.message ?? "날씨 조회에 실패했습니다.");
        return;
      }
      setWeather(response.data);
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

  const WeatherIcon = useMemo(() => {
    if (!weather) {
      return Cloud;
    }
    return resolveWeatherIcon(weather.weather.icon);
  }, [weather]);

  const hourlyForecast = weather?.hourlyForecast ?? [];
  const hourlySummaryText = useMemo(() => {
    if (hourlyForecast.length === 0) {
      return "시간별 강수 예보 정보가 아직 없습니다.";
    }

    const maxProbability = Math.max(
      ...hourlyForecast.map(
        (hourlyItem) => hourlyItem.precipitationProbability,
      ),
    );
    const maxTemperature = Math.max(
      ...hourlyForecast.map((hourlyItem) => hourlyItem.temperature),
    );
    if (maxProbability >= 30) {
      return `비 소식이 있습니다. 향후 12시간 내 최고 기온은 ${maxTemperature.toFixed(0)}°C, 강수 확률은 최대 ${maxProbability.toFixed(0)}% 입니다.`;
    }
    return `당분간 큰 비 소식은 없습니다. 향후 12시간 내 최고 기온은 ${maxTemperature.toFixed(0)}°C 입니다.`;
  }, [hourlyForecast]);

  const hourlyChart = useMemo(
    () => buildHourlyChartData(hourlyForecast),
    [hourlyForecast],
  );

  return (
    <div className="space-y-4">
      {!hideSearch ? (
        <section className="space-y-3 rounded-2xl border border-white/10 bg-black/20 p-4">
          <>
            <p className="text-sm text-white/80">
              도시명을 입력한 뒤 검색 결과에서 지역을 선택해 오늘 날씨를 조회해
              주세요.
            </p>
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="도시명을 입력하세요. 예) Seoul, Busan, Tokyo"
              className="h-10 border-white/20 bg-white/5 text-white placeholder:text-white/50"
            />

            {!debouncedQuery ? (
              <p className="text-sm text-white/65">
                지역명을 입력하면 검색 결과가 표시됩니다.
              </p>
            ) : null}
            {searchLoading ? (
              <div className="flex items-center gap-2 text-sm text-white/70">
                <Spinner className="size-4" />
                지역을 검색 중입니다.
              </div>
            ) : null}
            {searchError ? (
              <p className="text-sm text-rose-300">{searchError}</p>
            ) : null}
            {debouncedQuery &&
            !searchLoading &&
            !searchError &&
            locations.length === 0 ? (
              <p className="text-sm text-white/65">
                검색 결과가 없습니다. 조금 더 구체적인 지역명으로 다시 시도해
                주세요.
              </p>
            ) : null}

            {locations.length > 0 ? (
              <div className="grid gap-2 sm:grid-cols-2">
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
                      className="h-auto justify-start whitespace-normal border-white/20 bg-white/5 px-3 py-2 text-left text-white hover:bg-white/15"
                      onClick={() => handleSelectLocation(location)}
                    >
                      <span className="inline-flex items-start gap-2">
                        <MapPin className="mt-0.5 size-4 shrink-0" />
                        <span className="text-sm">
                          {formatLocationLabel(location)}
                        </span>
                      </span>
                    </Button>
                  );
                })}
              </div>
            ) : null}
          </>
        </section>
      ) : searchError ? (
        <section className="space-y-3 rounded-2xl border border-white/10 bg-black/20 p-4">
          <p className="text-sm text-rose-300">{searchError}</p>
        </section>
      ) : null}

      <section className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
        {!selectedLocation && !weatherLoading && !weather ? (
          <p className="text-sm text-white/65">
            먼저 검색 결과에서 지역을 선택해 주세요.
          </p>
        ) : null}

        {weatherLoading ? (
          <div className="flex items-center gap-2 text-sm text-white/70">
            <Spinner className="size-4" />
            오늘 날씨를 불러오는 중입니다.
          </div>
        ) : null}

        {weatherError ? (
          <p className="text-sm text-rose-300">{weatherError}</p>
        ) : null}

        {weather ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm text-white/70">지역</p>
                <p className="text-xl font-semibold text-white">
                  {formatLocationLabel(weather.location)}
                </p>
                <p className="text-xs text-white/60">
                  관측 시각:{" "}
                  {formatObservedAt(
                    weather.current.observedAt,
                    weather.location.timezone,
                  )}
                </p>
              </div>
              <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                <WeatherIcon className="size-5 text-white/90" />
                <span className="text-sm font-medium text-white">
                  {weather.weather.label}
                </span>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-black/25 p-3">
                <p className="text-xs text-white/60">현재 기온 / 체감 온도</p>
                <p className="mt-1 text-lg font-semibold text-white">
                  {formatTemperature(weather.current.temperature)} /{" "}
                  {formatTemperature(weather.current.apparentTemperature)}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/25 p-3">
                <p className="text-xs text-white/60">오늘 최고 / 최저</p>
                <p className="mt-1 text-lg font-semibold text-white">
                  {formatTemperature(weather.temperature.max)} /{" "}
                  {formatTemperature(weather.temperature.min)}
                </p>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/85">
                <Droplets className="size-4" />
                강수 확률 {weather.precipitationProbability.toFixed(1)}%
              </div>
              <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/85">
                <Droplets className="size-4" />
                습도 {weather.humidity.toFixed(1)}%
              </div>
              <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/85">
                <Thermometer className="size-4" />
                강수량 {weather.precipitation.toFixed(1)}mm
              </div>
              <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/85">
                <Wind className="size-4" />
                풍속 {weather.windSpeed.toFixed(1)}km/h
              </div>
              <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/85">
                <Sunrise className="size-4" />
                일출{" "}
                {formatSunTime(
                  weather.sunTimes?.sunrise ?? null,
                  weather.location.timezone,
                )}
              </div>
              <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/85">
                <Sunset className="size-4" />
                일몰{" "}
                {formatSunTime(
                  weather.sunTimes?.sunset ?? null,
                  weather.location.timezone,
                )}
              </div>
            </div>

            <section className="overflow-hidden rounded-[2rem] border border-white/20 bg-[radial-gradient(circle_at_20%_20%,rgba(168,223,255,0.34),transparent_60%),linear-gradient(180deg,rgba(140,197,236,0.35)_0%,rgba(112,175,219,0.2)_42%,rgba(97,175,152,0.35)_100%)] p-4">
              <p className="text-2xl font-semibold leading-snug text-white/95 sm:text-[2rem]">
                {hourlySummaryText}
              </p>
              <div className="my-4 h-px bg-white/25" />

              {hourlyForecast.length === 0 ? (
                <p className="text-sm text-white/85">
                  시간별 예보 데이터가 없어 타임라인을 표시할 수 없습니다. 다시
                  조회해 주세요.
                </p>
              ) : (
                <div className="overflow-x-auto pb-2">
                  <div className="min-w-max">
                    <div className="grid auto-cols-[74px] grid-flow-col text-center">
                      {hourlyForecast.map((hourlyItem, index) => {
                        const HourIcon = resolveWeatherIcon(
                          hourlyItem.weather.icon,
                        );
                        return (
                          <div
                            key={`${hourlyItem.time ?? "unknown"}:${index}`}
                            className="space-y-2 px-1"
                          >
                            <p className="text-sm font-medium text-white/80">
                              {formatHourlyTimeLabel(hourlyItem.time)}
                            </p>
                            <div className="flex justify-center">
                              <HourIcon className="size-8 text-white/90" />
                            </div>
                            <p className="text-[2rem] font-semibold leading-none text-white">
                              {hourlyItem.temperature.toFixed(0)}°
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-2 px-1">
                      <svg
                        width={hourlyChart.svgWidth}
                        height={52}
                        viewBox={`0 0 ${hourlyChart.svgWidth} 52`}
                        className="overflow-visible"
                        aria-hidden
                      >
                        <polyline
                          fill="none"
                          stroke="rgba(251,237,128,0.92)"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={hourlyChart.points}
                        />
                        {hourlyChart.circles.map((point, index) => (
                          <circle
                            key={index}
                            cx={point.x}
                            cy={point.y}
                            r="4"
                            fill="rgba(255,255,255,0.95)"
                          />
                        ))}
                      </svg>
                    </div>

                    <div className="mt-1 grid auto-cols-[74px] grid-flow-col text-center text-sm text-white/85">
                      {hourlyForecast.map((hourlyItem, index) => (
                        <div
                          key={`${hourlyItem.time ?? "unknown"}:probability:${index}`}
                          className="inline-flex items-center justify-center gap-1 px-1"
                        >
                          <Droplets className="size-4 text-white/75" />
                          {hourlyItem.precipitationProbability.toFixed(0)}%
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
        ) : null}
      </section>
    </div>
  );
}
