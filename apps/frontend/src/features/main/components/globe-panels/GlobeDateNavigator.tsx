import { addDays, format, isSameDay, startOfDay } from "date-fns";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from "react";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/overlay/popover";
import { ModeSwitchingCalendar } from "@/features/globe/components/ModeSwitchingCalendar";

type GlobeDateNavigatorProps = {
  visible: boolean;
  date: Date;
  isSubdued?: boolean;
  onDateChange: (date: Date) => void;
};

const DATE_LABEL_FORMAT = "MM.dd";

export function GlobeDateNavigator({
  visible,
  date,
  isSubdued = false,
  onDateChange,
}: GlobeDateNavigatorProps) {
  const [isMounted, setIsMounted] = useState(false);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    originDate: Date;
    appliedOffset: number;
  } | null>(null);
  const wheelAccumulatorRef = useRef(0);
  const today = useMemo(() => startOfDay(new Date()), []);
  const visibleDates = useMemo(
    () => Array.from({ length: 9 }, (_, index) => addDays(date, index - 4)),
    [date],
  );
  const arcPoints = useMemo(() => {
    const centerX = 290;
    const centerY = -22;
    const radiusX = 260;
    const radiusY = 116;

    return visibleDates.map((item, index) => {
      const ratio = index / Math.max(visibleDates.length - 1, 1);
      const angle = Math.PI * (0.14 + ratio * 0.72);
      const x = centerX + radiusX * Math.cos(angle);
      const y = centerY + radiusY * Math.sin(angle);
      const distanceFromCenter = Math.abs(
        index - Math.floor(visibleDates.length / 2),
      );
      const emphasis = Math.max(0, 1 - distanceFromCenter / 4.5);

      return {
        item,
        x,
        y,
        emphasis,
      };
    });
  }, [visibleDates]);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  if (!visible || !isMounted) return null;

  const commitDateOffset = (baseDate: Date, offset: number) => {
    onDateChange(startOfDay(addDays(baseDate, offset)));
  };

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

    const offset = Math.round((dragState.startX - event.clientX) / 34);
    if (offset === dragState.appliedOffset) return;

    dragState.appliedOffset = offset;
    commitDateOffset(dragState.originDate, offset);
  };

  const handlePointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    const dragState = dragStateRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;
    dragStateRef.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const handleWheel = (event: ReactWheelEvent<SVGSVGElement>) => {
    event.preventDefault();
    event.stopPropagation();

    wheelAccumulatorRef.current += event.deltaY + event.deltaX;
    const step = 42;
    const offset =
      wheelAccumulatorRef.current > 0
        ? Math.floor(wheelAccumulatorRef.current / step)
        : Math.ceil(wheelAccumulatorRef.current / step);

    if (offset === 0) return;

    wheelAccumulatorRef.current -= offset * step;
    commitDateOffset(date, offset);
  };
  const returnToToday = () => {
    onDateChange(today);
  };
  const selectCalendarDate = (nextDate: Date) => {
    onDateChange(nextDate);
    setIsCalendarOpen(false);
  };
  const isTodaySelected = isSameDay(date, today);
  const restingClassName = isSubdued ? "-translate-y-12" : "-translate-y-7";
  const orbitClassName = isSubdued
    ? "opacity-45 group-hover:opacity-100 group-focus-within:opacity-100"
    : "opacity-60 group-hover:opacity-100 group-focus-within:opacity-100";

  return (
    <div className="pointer-events-none fixed inset-x-0 top-2 z-[120] flex justify-center px-4">
      <div className="group pointer-events-auto relative w-full max-w-[420px]">
        <div
          className={`relative px-3 pb-2 pt-0 transition-transform duration-300 ease-out ${restingClassName} group-hover:translate-y-0 group-focus-within:translate-y-0`}
        >
          <svg
            viewBox="0 0 580 160"
            className={`h-[92px] w-full drop-shadow-[0_2px_9px_rgba(0,0,0,0.92)] transition-opacity duration-300 ${orbitClassName}`}
            aria-label="날짜 선택 타임라인"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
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
              rx="260"
              ry="116"
              fill="none"
              stroke="url(#date-arc-stroke)"
              strokeWidth={isSubdued ? "1" : "1.2"}
            />

            {arcPoints.map(({ item, x, y, emphasis }) => {
              const isSelected = isSameDay(item, date);
              return (
                <g key={item.toISOString()}>
                  {!isSelected && (
                    <text
                      x={x}
                      y={y - 12}
                      textAnchor="middle"
                      fill={`rgba(240,249,255,${0.28 + emphasis * 0.44})`}
                      fontSize={9 + emphasis * 4}
                      fontWeight={isSameDay(item, today) ? 600 : 500}
                    >
                      {format(item, "d")}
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

          <div className="pointer-events-none absolute left-1/2 top-[0.65rem] flex -translate-x-1/2 items-center gap-1.5 opacity-0 transition-opacity duration-200 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
            {!isTodaySelected && (
              <button
                type="button"
                onClick={returnToToday}
                onPointerDown={(event) => event.stopPropagation()}
                aria-label="오늘 날짜로 이동"
                className="h-5 rounded-full border border-white/12 bg-black/8 px-2 text-[8px] font-medium tracking-[0.16em] text-white/54 backdrop-blur-[2px] transition-colors hover:border-white/24 hover:bg-white/[0.06] hover:text-white/84"
              >
                TODAY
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
                  className="group/calendar relative inline-flex items-center rounded-sm px-1 pb-1 text-[18px] font-semibold uppercase tracking-[0.22em] text-slate-100 transition-colors hover:text-white focus-visible:outline-none sm:text-[20px]"
                  aria-label="달력 열기"
                >
                  <span>{format(date, DATE_LABEL_FORMAT)}</span>
                  <span
                    className={`pointer-events-none absolute inset-x-1 bottom-1 h-px origin-center rounded-full bg-white/65 transition-transform duration-200 group-hover/calendar:scale-x-100 group-focus-visible/calendar:scale-x-100 ${
                      isCalendarOpen ? "scale-x-100" : "scale-x-0"
                    }`}
                  />
                </button>
              </PopoverAnchor>
              <PopoverContent
                align="end"
                alignOffset={18}
                sideOffset={12}
                className="z-[90] w-auto rounded-[1.15rem] border border-transparent bg-slate-950/42 p-2 shadow-none backdrop-blur-xl"
              >
                <ModeSwitchingCalendar
                  date={date}
                  setDate={selectCalendarDate}
                />
              </PopoverContent>
            </Popover>
            <p className="-mt-0.5 text-[10px] tracking-[0.3em] text-slate-300/50">
              {format(date, "yyyy")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
