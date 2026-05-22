import { addHours, format, isSameHour, startOfHour } from "date-fns";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/overlay/popover";
import { ModeSwitchingCalendar } from "@/features/globe/components/ModeSwitchingCalendar";
import {
  getTodayWeatherDateRange,
  isWeatherDateInRange,
} from "@/features/weather/date-range";
import type { PipelineRun } from "@/features/issue/types";

type GlobeDateNavigatorProps = {
  visible: boolean;
  date: Date;
  isSubdued?: boolean;
  availableRuns?: PipelineRun[];
  onDateChange: (date: Date) => void;
};

const HOUR_ARC_HALF_RANGE = 6;
const TRACKPAD_WHEEL_THRESHOLD = 80;

function formatMeridiemHour(date: Date) {
  return String(date.getHours() % 12 || 12).padStart(2, "0");
}

function formatLocalDateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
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

function isSameLocalDate(left: Date, right: Date) {
  return formatLocalDateKey(left) === formatLocalDateKey(right);
}

function findClosestRunIndex(
  runs: Array<PipelineRun & { runDate: Date }>,
  targetDate: Date,
) {
  if (runs.length === 0) {
    return 0;
  }

  let bestIndex = 0;
  let bestDistance = Number.POSITIVE_INFINITY;

  runs.forEach((run, index) => {
    const distance = Math.abs(run.runDate.getTime() - targetDate.getTime());
    if (distance < bestDistance) {
      bestIndex = index;
      bestDistance = distance;
    }
  });

  return bestIndex;
}

function resolveRunForDate(
  runs: Array<PipelineRun & { runDate: Date }>,
  targetDate: Date,
) {
  const sameDayRuns = runs.filter((run) =>
    isSameLocalDate(run.runDate, targetDate),
  );
  if (sameDayRuns.length === 0) {
    return null;
  }

  return sameDayRuns.reduce((closestRun, run) => {
    const closestDistance = Math.abs(
      closestRun.runDate.getTime() - targetDate.getTime(),
    );
    const runDistance = Math.abs(run.runDate.getTime() - targetDate.getTime());
    return runDistance < closestDistance ? run : closestRun;
  }, sameDayRuns[0]);
}

function getLatestAvailableTime(runs: Array<PipelineRun & { runDate: Date }>) {
  return runs.at(-1)?.runDate ?? startOfHour(new Date());
}

export function GlobeDateNavigator({
  visible,
  date,
  isSubdued = false,
  availableRuns,
  onDateChange,
}: GlobeDateNavigatorProps) {
  const [isMounted, setIsMounted] = useState(false);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const weatherDateRange = useMemo(() => getTodayWeatherDateRange(), [date]);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    originDate: Date;
    appliedOffset: number;
  } | null>(null);
  const wheelAccumulatorRef = useRef(0);
  const timelineSvgRef = useRef<SVGSVGElement | null>(null);
  const currentHour = startOfHour(new Date());
  const parsedAvailableRuns = useMemo(
    () =>
      (availableRuns ?? [])
        .map((run) => {
          const runDate = new Date(run.runAt);
          return Number.isNaN(runDate.getTime())
            ? null
            : { ...run, runDate: startOfHour(runDate) };
        })
        .filter((run): run is PipelineRun & { runDate: Date } => Boolean(run))
        .sort(
          (left, right) => left.runDate.getTime() - right.runDate.getTime(),
        ),
    [availableRuns],
  );
  const hasAvailableRuns = parsedAvailableRuns.length > 0;
  const availableDateKeys = useMemo(() => {
    if (!hasAvailableRuns) {
      return undefined;
    }

    return new Set(
      parsedAvailableRuns.map((run) => formatLocalDateKey(run.runDate)),
    );
  }, [hasAvailableRuns, parsedAvailableRuns]);

  const currentDayRuns = useMemo(() => {
    return parsedAvailableRuns.filter((run) =>
      isSameLocalDate(run.runDate, date),
    );
  }, [parsedAvailableRuns, date]);

  const hasCurrentDayRuns = currentDayRuns.length > 0;
  const availableDateRange = useMemo(() => {
    if (!hasAvailableRuns) {
      return weatherDateRange;
    }

    const firstRun = parsedAvailableRuns[0].runDate;
    const lastRun = parsedAvailableRuns[parsedAvailableRuns.length - 1].runDate;

    return {
      from: startOfLocalDay(firstRun),
      to: endOfLocalDay(lastRun),
    };
  }, [hasAvailableRuns, parsedAvailableRuns, weatherDateRange]);
  const visibleHourItems = useMemo(() => {
    if (!hasCurrentDayRuns) {
      return Array.from(
        { length: HOUR_ARC_HALF_RANGE * 2 + 1 },
        (_, index) => ({
          item: addHours(date, index - HOUR_ARC_HALF_RANGE),
          hourOffset: index - HOUR_ARC_HALF_RANGE,
        }),
      );
    }

    const selectedRunIndex = findClosestRunIndex(currentDayRuns, date);
    const startIndex = Math.max(0, selectedRunIndex - HOUR_ARC_HALF_RANGE);
    const endIndex = Math.min(
      currentDayRuns.length,
      selectedRunIndex + HOUR_ARC_HALF_RANGE + 1,
    );

    return currentDayRuns.slice(startIndex, endIndex).map((run, index) => ({
      item: run.runDate,
      hourOffset: startIndex + index - selectedRunIndex,
    }));
  }, [date, hasCurrentDayRuns, currentDayRuns]);
  const arcPoints = useMemo(() => {
    const centerX = 290;
    const centerY = -22;
    const radiusX = 282;
    const radiusY = 116;

    return visibleHourItems.map(({ item, hourOffset }) => {
      const angle = Math.PI * (0.5 - (hourOffset / HOUR_ARC_HALF_RANGE) * 0.39);
      const x = centerX + radiusX * Math.cos(angle);
      const y = centerY + radiusY * Math.sin(angle);
      const distanceFromCenter = Math.abs(hourOffset);
      const emphasis = Math.max(0, 1 - distanceFromCenter / 6);

      return {
        item,
        hourOffset,
        x,
        y,
        emphasis,
      };
    });
  }, [visibleHourItems]);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!visible || !isMounted) {
      return;
    }

    const latestAvailableTime = getLatestAvailableTime(parsedAvailableRuns);
    const selectedRun = hasAvailableRuns
      ? resolveRunForDate(parsedAvailableRuns, date)
      : null;

    if (
      isWeatherDateInRange(date, availableDateRange) &&
      date <= latestAvailableTime &&
      (!hasAvailableRuns || isSameHour(date, selectedRun?.runDate ?? date))
    ) {
      return;
    }

    const nextDate = selectedRun?.runDate ?? latestAvailableTime;
    if (!isSameHour(date, nextDate)) {
      onDateChange(nextDate);
    }
  }, [
    availableDateRange,
    date,
    hasAvailableRuns,
    isMounted,
    onDateChange,
    parsedAvailableRuns,
    visible,
  ]);

  const commitDateChange = useCallback(
    (nextDate: Date) => {
      if (hasAvailableRuns) {
        const nextRun = resolveRunForDate(parsedAvailableRuns, nextDate);
        if (!nextRun) {
          return false;
        }

        onDateChange(nextRun.runDate);
        return true;
      }

      const latestAvailableTime = getLatestAvailableTime(parsedAvailableRuns);

      if (
        !isWeatherDateInRange(nextDate, availableDateRange) ||
        nextDate > latestAvailableTime
      ) {
        return false;
      }

      onDateChange(nextDate);
      return true;
    },
    [availableDateRange, hasAvailableRuns, onDateChange, parsedAvailableRuns],
  );

  const commitHourOffset = useCallback(
    (baseDate: Date, offset: number) => {
      if (hasAvailableRuns) {
        const currentIndex = findClosestRunIndex(parsedAvailableRuns, baseDate);
        const nextIndex = Math.min(
          parsedAvailableRuns.length - 1,
          Math.max(0, currentIndex + offset),
        );
        const nextRun = parsedAvailableRuns[nextIndex];
        if (nextRun && !isSameHour(nextRun.runDate, date)) {
          onDateChange(nextRun.runDate);
        }
        return;
      }

      commitDateChange(startOfHour(addHours(baseDate, offset)));
    },
    [
      commitDateChange,
      date,
      hasAvailableRuns,
      onDateChange,
      parsedAvailableRuns,
    ],
  );

  const handlePointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      originDate: date,
      appliedOffset: 0,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const dragState = dragStateRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;

    const offset = Math.round((dragState.startX - event.clientX) / 24);
    if (offset === dragState.appliedOffset) return;

    dragState.appliedOffset = offset;
    commitHourOffset(dragState.originDate, offset);
  };

  const handlePointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    const dragState = dragStateRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;
    dragStateRef.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const handleWheel = useCallback(
    (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();

      const delta = event.deltaY || event.deltaX;
      if (delta === 0) return;

      const direction = delta > 0 ? 1 : -1;
      const isMouseWheelInput = event.deltaMode !== 0 || Math.abs(delta) >= 50;

      if (isMouseWheelInput) {
        wheelAccumulatorRef.current = 0;
        commitHourOffset(date, direction);
        return;
      }

      wheelAccumulatorRef.current += delta;
      if (Math.abs(wheelAccumulatorRef.current) < TRACKPAD_WHEEL_THRESHOLD) {
        return;
      }

      commitHourOffset(date, wheelAccumulatorRef.current > 0 ? 1 : -1);
      wheelAccumulatorRef.current = 0;
    },
    [commitHourOffset, date],
  );

  useEffect(() => {
    const timelineSvg = timelineSvgRef.current;
    if (!timelineSvg || !visible || !isMounted) return;

    timelineSvg.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      timelineSvg.removeEventListener("wheel", handleWheel);
    };
  }, [handleWheel, isMounted, visible]);

  if (!visible || !isMounted) return null;

  const returnToCurrentHour = () => {
    commitDateChange(getLatestAvailableTime(parsedAvailableRuns));
  };
  const selectCalendarDate = (nextDate: Date) => {
    const mergedDate = new Date(nextDate);
    mergedDate.setHours(date.getHours(), 0, 0, 0);
    if (commitDateChange(mergedDate)) {
      setIsCalendarOpen(false);
    }
  };
  const currentFocusDate = hasAvailableRuns
    ? getLatestAvailableTime(parsedAvailableRuns)
    : currentHour;
  const isCurrentHourSelected = isSameHour(date, currentFocusDate);
  const restingClassName = isSubdued ? "-translate-y-12" : "-translate-y-7";
  const orbitClassName = isSubdued
    ? "opacity-45 group-hover:opacity-100 group-focus-within:opacity-100 group-data-[calendar-open=true]:opacity-100"
    : "opacity-60 group-hover:opacity-100 group-focus-within:opacity-100 group-data-[calendar-open=true]:opacity-100";

  return (
    <div className="pointer-events-none fixed inset-x-0 top-2 z-[120] flex justify-center px-4">
      <div
        className="group pointer-events-auto relative w-full max-w-[500px]"
        data-calendar-open={isCalendarOpen}
      >
        <div
          className={`relative px-3 pb-2 pt-0 transition-transform duration-300 ease-out ${restingClassName} group-hover:translate-y-0 group-focus-within:translate-y-0 group-data-[calendar-open=true]:translate-y-0`}
        >
          <svg
            ref={timelineSvgRef}
            viewBox="0 0 580 160"
            className={`h-[92px] w-full drop-shadow-[0_2px_9px_rgba(0,0,0,0.92)] transition-opacity duration-300 ${orbitClassName}`}
            aria-label="시간 선택 타임라인"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ touchAction: "none" }}
          >
            <defs>
              <linearGradient
                id="date-arc-stroke"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="0%"
              >
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.10" />
                <stop offset="50%" stopColor="#e2f7ff" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0.10" />
              </linearGradient>
              <radialGradient id="date-arc-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#cdf1ff" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#cdf1ff" stopOpacity="0" />
              </radialGradient>
            </defs>

            <ellipse
              cx="290"
              cy="-22"
              rx="282"
              ry="116"
              fill="none"
              stroke="url(#date-arc-stroke)"
              strokeWidth={isSubdued ? "1" : "1.2"}
            />

            {arcPoints.map(({ hourOffset, item, x, y, emphasis }) => {
              const isSelected = hourOffset === 0;
              return (
                <g key={item.toISOString()}>
                  {!isSelected && (
                    <text
                      x={x}
                      y={y - 12}
                      textAnchor="middle"
                      fill={`rgba(240,249,255,${0.28 + emphasis * 0.44})`}
                      fontSize={7.5 + emphasis * 3.5}
                      fontWeight={isSameHour(item, currentHour) ? 700 : 500}
                    >
                      {formatMeridiemHour(item)}
                    </text>
                  )}
                </g>
              );
            })}

            <circle cx="290" cy="94" r="6.5" fill="rgba(220,244,255,0.96)" />
            <circle cx="290" cy="94" r="10" fill="url(#date-arc-glow)" />
            <circle
              cx="290"
              cy="94"
              r="7.5"
              fill="none"
              stroke="rgba(255,255,255,0.62)"
              strokeWidth="1"
            />
          </svg>

          <div className="pointer-events-none absolute left-1/2 top-[0.65rem] flex -translate-x-1/2 items-center gap-1.5 opacity-0 transition-opacity duration-200 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-data-[calendar-open=true]:pointer-events-auto group-data-[calendar-open=true]:opacity-100">
            {!isCurrentHourSelected && (
              <button
                type="button"
                onClick={returnToCurrentHour}
                onPointerDown={(event) => event.stopPropagation()}
                aria-label="현재 시간으로 이동"
                className="h-5 rounded-full border border-white/12 bg-black/8 px-2 text-[8px] font-medium tracking-[0.16em] text-white/54 backdrop-blur-[2px] transition-colors hover:border-white/24 hover:bg-white/[0.06] hover:text-white/84"
              >
                NOW
              </button>
            )}
          </div>

          <div className="pointer-events-auto relative z-20 -mt-7 flex flex-col items-center justify-center text-center">
            <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
              <PopoverAnchor asChild>
                <button
                  type="button"
                  onPointerDown={(event) => event.stopPropagation()}
                  onPointerUp={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation();
                    setIsCalendarOpen((open) => !open);
                  }}
                  className="group/calendar relative inline-flex items-center gap-1.5 rounded-sm px-1 pb-1 text-slate-100 transition-colors hover:text-white focus-visible:outline-none"
                  aria-label="달력 열기"
                >
                  <span className="text-[18px] font-semibold tracking-[0.22em] sm:text-[20px]">
                    {formatMeridiemHour(date)}
                  </span>
                  <span className="rounded-sm border border-white/18 bg-white/[0.075] px-1.5 py-0.5 text-[8px] font-semibold leading-none tracking-[0.12em] text-slate-100/72 shadow-[0_0_10px_rgba(255,255,255,0.05)] sm:text-[9px]">
                    {format(date, "a")}
                  </span>
                  <span
                    className={`pointer-events-none absolute inset-x-1 bottom-1 h-px origin-center rounded-full bg-white/65 transition-transform duration-200 group-hover/calendar:scale-x-100 group-focus-visible/calendar:scale-x-100 ${
                      isCalendarOpen ? "scale-x-100" : "scale-x-0"
                    }`}
                  />
                </button>
              </PopoverAnchor>
              <PopoverContent
                align="center"
                sideOffset={12}
                className="z-[90] w-auto rounded-[1.15rem] border border-transparent bg-slate-950/42 p-2 shadow-none backdrop-blur-xl"
              >
                <ModeSwitchingCalendar
                  date={date}
                  setDate={selectCalendarDate}
                  availableDateRange={availableDateRange}
                  availableDateKeys={availableDateKeys}
                />
              </PopoverContent>
            </Popover>
            <p className="-mt-0.5 text-[10px] tracking-[0.3em] text-slate-300/50">
              {format(date, "yyyy.MM.dd")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
