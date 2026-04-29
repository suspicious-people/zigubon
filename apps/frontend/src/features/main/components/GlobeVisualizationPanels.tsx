import { addDays, format, isSameDay, startOfDay } from "date-fns";
import { Search, MapPinned, Flag } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from "react";
import CountryIssueRightPanel from "@/features/main/components/CountryIssueRightPanel";
import { Button } from "@/components/ui/action/button";
import { Input } from "@/components/ui/form/input";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/overlay/popover";
import { ModeSwitchingCalendar } from "@/features/globe/components/ModeSwitchingCalendar";
import type {
  CountryFeature,
  CountryIssueData,
  IssueData,
  PlaceSearchResult,
} from "@/features/main/components/globe.types";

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

type RelatedCountryInfo = {
  iso: string;
  name: string;
  description: string;
};

type GlobeHoverInfoCardProps = {
  visible: boolean;
  kind: "country" | "issue" | "subIssue";
  title: string;
  subtitle: string;
  topIssue: string | null;
};

export function GlobeHoverInfoCard({
  visible,
  kind,
  title,
  subtitle,
  topIssue,
}: GlobeHoverInfoCardProps) {
  if (!visible) return null;

  const kindStyle =
    kind === "subIssue"
      ? "border-cyan-300/45 bg-[linear-gradient(180deg,rgba(9,41,57,0.88),rgba(7,23,40,0.9))]"
      : kind === "issue"
        ? "border-sky-200/45 bg-[linear-gradient(180deg,rgba(24,48,76,0.86),rgba(10,24,43,0.9))]"
        : "border-indigo-200/30 bg-[linear-gradient(180deg,rgba(28,40,62,0.84),rgba(10,20,35,0.9))]";

  return (
    <div
      className={`absolute top-24 lg:top-28 left-6 lg:left-10 z-20 rounded-xl p-4 shadow-2xl border backdrop-blur-md transition-all duration-200 ${kindStyle}`}
    >
      <div className="text-primary font-bold text-xl">{title}</div>
      <div className="mt-1 text-sm text-cyan-50/75">{subtitle}</div>
      {topIssue && (
        <div className="mt-1 text-xs text-cyan-100/80">
          대표 이슈: {topIssue}
        </div>
      )}
    </div>
  );
}

type GlobeMiddleIssueListProps = {
  rightPanelWidthCss: string;
  selectedCountryIssue: CountryIssueData;
  selectedIssueId: string | null;
  selectedSubIssueId: string | null;
  onIssueSelect: (issueId: string) => void;
  onIssueDrillDown: (issueId: string) => void;
  onSubIssueSelect: (subIssueId: string) => void;
  onBackFromDetail: () => void;
  onReturnToTop10: () => void;
  isDetailMode: boolean;
  isSubIssueZoomLevel: boolean;
  subIssueViewMode: "zoom" | "drilldown" | null;
};

export function GlobeMiddleIssueList({
  rightPanelWidthCss,
  selectedCountryIssue,
  selectedIssueId,
  selectedSubIssueId,
  onIssueSelect: _onIssueSelect,
  onIssueDrillDown,
  onSubIssueSelect,
  onBackFromDetail,
  onReturnToTop10,
  isDetailMode,
  isSubIssueZoomLevel: _isSubIssueZoomLevel,
  subIssueViewMode: _subIssueViewMode,
}: GlobeMiddleIssueListProps) {
  const floatingListDragRef = useRef<{
    pointerId: number | null;
    startY: number;
    scrollTop: number;
    didDrag: boolean;
  }>({
    pointerId: null,
    startY: 0,
    scrollTop: 0,
    didDrag: false,
  });
  const floatingListRef = useRef<HTMLDivElement | null>(null);
  const subIssueButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const issues = useMemo(
    () => selectedCountryIssue.issues.slice(0, 10),
    [selectedCountryIssue],
  );
  const activeIssueId = selectedIssueId ?? issues[0]?.id ?? null;
  const activeIssue = useMemo(
    () =>
      issues.find((issue) => issue.id === activeIssueId) ?? issues[0] ?? null,
    [activeIssueId, issues],
  );
  const shouldShowSubIssueList = Boolean(selectedSubIssueId && activeIssue);

  const requestCenterFloatingSubIssue = useCallback((subIssueId: string) => {
    const container = floatingListRef.current;
    const target = subIssueButtonRefs.current.get(subIssueId);
    if (!container || !target) return null;

    return window.requestAnimationFrame(() => {
      const containerRect = container.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const targetCenterOffset =
        targetRect.top -
        containerRect.top -
        (containerRect.height - targetRect.height) / 2;
      container.scrollTo({
        top: Math.max(0, container.scrollTop + targetCenterOffset),
        behavior: "smooth",
      });
    });
  }, []);

  useEffect(() => {
    if (!shouldShowSubIssueList || !selectedSubIssueId) return;
    const frameId = requestCenterFloatingSubIssue(selectedSubIssueId);
    if (frameId === null) return;

    return () => window.cancelAnimationFrame(frameId);
  }, [
    requestCenterFloatingSubIssue,
    selectedSubIssueId,
    shouldShowSubIssueList,
  ]);

  const handleFloatingListPointerDown = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    const eventTarget = event.target;
    const targetElement = eventTarget instanceof Element ? eventTarget : null;
    const startedOnButton = Boolean(targetElement?.closest("button"));

    const target = event.currentTarget;
    floatingListDragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      scrollTop: target.scrollTop,
      didDrag: false,
    };
    if (!startedOnButton) {
      target.setPointerCapture(event.pointerId);
    }
  };

  const handleFloatingListPointerMove = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    const dragState = floatingListDragRef.current;
    if (dragState.pointerId !== event.pointerId) return;

    const deltaY = event.clientY - dragState.startY;
    if (Math.abs(deltaY) > 3) {
      dragState.didDrag = true;
    }

    if (dragState.didDrag) {
      event.currentTarget.scrollTop = dragState.scrollTop - deltaY;
      event.preventDefault();
    }
  };

  const handleFloatingListPointerEnd = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    const dragState = floatingListDragRef.current;
    if (dragState.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragState.pointerId = null;
  };

  const shouldIgnoreFloatingClick = () => {
    if (!floatingListDragRef.current.didDrag) return false;
    window.setTimeout(() => {
      floatingListDragRef.current.didDrag = false;
    }, 0);
    return true;
  };

  const openIssueSubIssueList = (issueId: string) => {
    onIssueDrillDown(issueId);
  };

  const renderFloatingSubIssueList = (
    issue: IssueData,
    showBackButton: boolean,
  ) => (
    <>
      <div className="relative z-10 flex items-center justify-between gap-4 px-1">
        <p className="min-w-0 flex-1 truncate text-lg font-semibold text-cyan-50 drop-shadow-[0_0_14px_rgba(103,232,249,0.35)]">
          {issue.title}
        </p>
        <button
          type="button"
          className="relative isolate h-8 shrink-0 rounded-md border border-cyan-100/12 px-3 text-xs font-medium text-cyan-50/78 outline-none transition-all duration-200 before:absolute before:inset-0 before:-z-10 before:rounded-md before:bg-[linear-gradient(135deg,rgba(103,232,249,0.18),rgba(56,189,248,0.045)_46%,rgba(15,23,42,0.2))] before:shadow-[0_0_18px_rgba(34,211,238,0.12)] hover:border-cyan-100/28 hover:text-cyan-50 hover:before:bg-[linear-gradient(135deg,rgba(103,232,249,0.25),rgba(56,189,248,0.07)_46%,rgba(15,23,42,0.24))] focus-visible:ring-2 focus-visible:ring-cyan-200/40"
          onClick={() => {
            if (showBackButton && isDetailMode) {
              onBackFromDetail();
              return;
            }
            onReturnToTop10();
          }}
        >
          뒤로가기
        </button>
      </div>
      <div
        ref={floatingListRef}
        className="relative z-10 mt-7 max-h-[54vh] cursor-grab overflow-y-auto px-1 active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onPointerDown={handleFloatingListPointerDown}
        onPointerMove={handleFloatingListPointerMove}
        onPointerUp={handleFloatingListPointerEnd}
        onPointerCancel={handleFloatingListPointerEnd}
      >
        <div className="flex flex-col gap-5 py-2 pr-3">
          {issue.subIssues.map((subIssue, index) => {
            const isActive = subIssue.id === selectedSubIssueId;
            const middleIndex = (issue.subIssues.length - 1) / 2;
            const normalizedArc =
              middleIndex === 0 ? 0 : (index - middleIndex) / middleIndex;
            const arcDepth = 1 - Math.min(1, Math.abs(normalizedArc));
            const arcOffset = Math.round(arcDepth * 42);
            const activeOffset = isActive ? 10 : 0;
            const arcScale = isActive ? 1.035 : 0.96 + arcDepth * 0.04;

            return (
              <button
                key={subIssue.id}
                ref={(node) => {
                  if (node) {
                    subIssueButtonRefs.current.set(subIssue.id, node);
                    return;
                  }
                  subIssueButtonRefs.current.delete(subIssue.id);
                }}
                type="button"
                onClick={() => {
                  if (shouldIgnoreFloatingClick()) return;
                  requestCenterFloatingSubIssue(subIssue.id);
                  onSubIssueSelect(subIssue.id);
                }}
                className={`group relative flex w-full items-center gap-4 px-1 py-1 text-left transition-all duration-200 ${
                  isActive ? "z-10" : "hover:z-10"
                }`}
                style={{
                  transform: `translateX(${arcOffset + activeOffset}px) scale(${arcScale})`,
                  transformOrigin: "left center",
                }}
              >
                <span
                  className={`h-px w-12 shrink-0 bg-gradient-to-r from-transparent transition-opacity ${
                    isActive
                      ? "via-cyan-100/90 to-cyan-100/10 opacity-100"
                      : "via-cyan-100/35 to-cyan-100/5 opacity-70 group-hover:opacity-100"
                  }`}
                />
                <span
                  className={`min-w-0 flex-1 truncate text-base leading-6 transition-all ${
                    isActive
                      ? "font-semibold text-cyan-50 drop-shadow-[0_0_16px_rgba(103,232,249,0.48)]"
                      : "text-cyan-50/76 drop-shadow-[0_0_10px_rgba(103,232,249,0.16)] group-hover:text-cyan-50 group-hover:drop-shadow-[0_0_14px_rgba(103,232,249,0.34)]"
                  }`}
                >
                  {subIssue.title}
                </span>
                <span
                  className={`h-px w-5 shrink-0 bg-gradient-to-r from-cyan-100/5 to-transparent transition-opacity ${
                    isActive
                      ? "opacity-90"
                      : "opacity-35 group-hover:opacity-70"
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>
    </>
  );

  return (
    <div
      className={`absolute top-1/2 -translate-y-1/2 z-30 p-6 lg:flex flex-col gap-6 pointer-events-none ${
        shouldShowSubIssueList ? "w-[min(420px,calc(100vw-2rem))]" : "w-[320px]"
      }`}
      style={{ right: rightPanelWidthCss }}
    >
      <div
        className={
          shouldShowSubIssueList
            ? "pointer-events-auto relative flex max-h-[76vh] flex-col overflow-visible bg-transparent p-0"
            : "pointer-events-auto flex max-h-[72vh] flex-col gap-3 overflow-y-auto pr-1"
        }
      >
        {shouldShowSubIssueList && activeIssue ? (
          renderFloatingSubIssueList(activeIssue, true)
        ) : (
          <>
            <div className="rounded-xl border border-sky-200/20 bg-slate-950/35 px-3 py-2 backdrop-blur">
              <p className="text-[11px] uppercase tracking-[0.14em] text-sky-100/70">
                Top 10 메인 이슈
              </p>
              <p className="mt-1 text-xs text-sky-100/80">
                이슈를 선택하면 지구본 위에 연결된 서브이슈가 표시됩니다.
              </p>
            </div>
            {issues.map((issue, index) => {
              const isActive = issue.id === activeIssueId;
              return (
                <button
                  key={issue.id}
                  type="button"
                  onClick={() => openIssueSubIssueList(issue.id)}
                  className={`group w-full rounded-lg border px-3 py-2 text-left transition-all ${
                    isActive
                      ? "border-cyan-300/55 bg-cyan-500/10"
                      : "border-white/15 bg-white/5 hover:translate-x-1 hover:border-white/30 hover:bg-white/[0.07]"
                  }`}
                >
                  <div className="flex w-full items-start gap-3">
                    <span
                      className={`mt-[1px] h-5 w-5 shrink-0 rounded-full border text-center text-[11px] leading-[18px] ${
                        isActive
                          ? "border-cyan-300 bg-cyan-500/20 text-cyan-100"
                          : "border-white/30 bg-white/10 text-white/80 group-hover:border-white/45 group-hover:text-white"
                      }`}
                    >
                      {index + 1}
                    </span>
                    <span
                      className={`text-sm leading-5 ${
                        isActive
                          ? "font-semibold text-cyan-100"
                          : "text-white/85 group-hover:text-white"
                      }`}
                    >
                      {issue.title}
                    </span>
                  </div>
                </button>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}

type GlobeIssuePanelSectionProps = {
  isVisible: boolean;
  selectedCountry: CountryFeature | null;
  selectedCountryIssue: CountryIssueData | null;
  selectedIssue: IssueData | null;
  panelSelectedIssueId: string | null;
  panelSelectedSubIssueId: string | null;
  rightPanelWidthCss: string;
  issueSummary: string;
  backgroundKnowledge: string;
  personalizedImpact: string;
  relatedCountries: RelatedCountryInfo[];
  getLocalizedCountryName: (country: CountryFeature) => string;
  onClose: () => void;
  onIssueSelect: (issueId: string) => void;
  onIssueDrillDown: (issueId: string) => void;
  onSubIssueSelect: (subIssueId: string) => void;
  onBackFromDetail: () => void;
  onReturnToTop10: () => void;
  isDetailMode: boolean;
  isSubIssueZoomLevel: boolean;
  subIssueViewMode: "zoom" | "drilldown" | null;
};

export function GlobeIssuePanelSection({
  isVisible,
  selectedCountry,
  selectedCountryIssue,
  selectedIssue: _selectedIssue,
  panelSelectedIssueId,
  panelSelectedSubIssueId,
  rightPanelWidthCss,
  issueSummary,
  backgroundKnowledge,
  personalizedImpact,
  relatedCountries,
  getLocalizedCountryName,
  onClose,
  onIssueSelect,
  onIssueDrillDown,
  onSubIssueSelect,
  onBackFromDetail,
  onReturnToTop10,
  isDetailMode,
  isSubIssueZoomLevel,
  subIssueViewMode,
}: GlobeIssuePanelSectionProps) {
  if (!isVisible || !selectedCountry || !selectedCountryIssue) return null;

  return (
    <>
      <GlobeMiddleIssueList
        rightPanelWidthCss={rightPanelWidthCss}
        selectedCountryIssue={selectedCountryIssue}
        selectedIssueId={panelSelectedIssueId}
        selectedSubIssueId={panelSelectedSubIssueId}
        onIssueSelect={onIssueSelect}
        onIssueDrillDown={onIssueDrillDown}
        onSubIssueSelect={onSubIssueSelect}
        onBackFromDetail={onBackFromDetail}
        onReturnToTop10={onReturnToTop10}
        isDetailMode={isDetailMode}
        isSubIssueZoomLevel={isSubIssueZoomLevel}
        subIssueViewMode={subIssueViewMode}
      />

      <CountryIssueRightPanel
        countryName={getLocalizedCountryName(selectedCountry)}
        countryCode={selectedCountry.properties.ISO_A3}
        issues={selectedCountryIssue.issues}
        selectedIssueId={panelSelectedIssueId}
        selectedSubIssueId={panelSelectedSubIssueId}
        issueSummary={issueSummary}
        backgroundKnowledge={backgroundKnowledge}
        personalizedImpact={personalizedImpact}
        relatedCountries={relatedCountries}
        onClose={onClose}
        onSubIssueSelect={onSubIssueSelect}
      />
    </>
  );
}

type GlobeCountrySidebarProps = {
  visible: boolean;
  countryQuery: string;
  filteredCountries: CountryFeature[];
  placeQuery: string;
  placeResults: PlaceSearchResult[];
  selectedPlaceId: string | null;
  isPlaceSearching: boolean;
  placeSearchError: string | null;
  selectedCountryIso: string | null;
  hoveredCountryIso: string | null;
  isFocusTransitioning: boolean;
  getLocalizedCountryName: (country: CountryFeature) => string;
  onQueryChange: (query: string) => void;
  onPlaceQueryChange: (query: string) => void;
  onPlaceSearch: () => void;
  onPlaceFocus: (place: PlaceSearchResult) => void;
  onCountryHover: (country: CountryFeature) => void;
  onCountryLeave: () => void;
  onCountryFocus: (country: CountryFeature) => void;
};

export function GlobeCountrySidebar({
  visible,
  countryQuery,
  filteredCountries,
  placeQuery,
  placeResults,
  selectedPlaceId,
  isPlaceSearching,
  placeSearchError,
  selectedCountryIso,
  hoveredCountryIso,
  isFocusTransitioning,
  getLocalizedCountryName,
  onQueryChange,
  onPlaceQueryChange,
  onPlaceSearch,
  onPlaceFocus,
  onCountryHover,
  onCountryLeave,
  onCountryFocus,
}: GlobeCountrySidebarProps) {
  const [searchMode, setSearchMode] = useState<"country" | "place">("country");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [listViewportHeight, setListViewportHeight] = useState(0);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const countryButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const isCountryMode = searchMode === "country";
  const activeQuery = isCountryMode ? countryQuery : placeQuery;
  const placeholder = isCountryMode
    ? "국가명 또는 ISO 검색"
    : "도시, 지명, 시설 검색";
  const listFadeMask =
    "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.58) 8%, rgba(0,0,0,1) 18%, rgba(0,0,0,1) 82%, rgba(0,0,0,0.58) 92%, transparent 100%)";
  const panelVerticalFadeMask =
    "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.6) 7%, black 14%, black 86%, rgba(0,0,0,0.6) 93%, transparent 100%)";
  const panelChannelMask =
    "radial-gradient(188px 276px at -96px 50%, transparent 0 88px, rgba(0,0,0,0.16) 104px, rgba(0,0,0,0.76) 124px, black 142px)";
  const hasSearchValue =
    countryQuery.trim().length > 0 || placeQuery.trim().length > 0;
  const showSearchControls = isSearchOpen || hasSearchValue;
  const shouldShowCenterBuffer = selectedCountryIso !== null;
  const focusAnchorRatio = showSearchControls ? 0.2 : 0.12;
  const focusItemHalfHeightPx = 20;
  const topBufferHeight = Math.max(
    0,
    listViewportHeight * focusAnchorRatio - focusItemHalfHeightPx,
  );
  const bottomBufferHeight = Math.max(
    0,
    listViewportHeight * (1 - focusAnchorRatio) - focusItemHalfHeightPx,
  );

  useEffect(() => {
    const container = listContainerRef.current;
    if (!container) return;

    const updateHeight = () => {
      setListViewportHeight(container.clientHeight);
    };

    updateHeight();

    const resizeObserver = new ResizeObserver(() => {
      updateHeight();
    });

    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
    };
  }, [showSearchControls, visible]);

  const scrollCountryIntoCenter = (iso: string) => {
    const container = listContainerRef.current;
    const target = countryButtonRefs.current.get(iso);
    if (!container || !target) return;

    const containerRect = container.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const targetAnchorOffset = containerRect.height * focusAnchorRatio;
    const nextScrollTop =
      container.scrollTop +
      (targetRect.top - containerRect.top) -
      (targetAnchorOffset - targetRect.height / 2);

    container.scrollTo({
      top: Math.max(0, nextScrollTop),
      behavior: "smooth",
    });
  };

  useEffect(() => {
    if (!selectedCountryIso || listViewportHeight === 0) return;
    const frameId = window.requestAnimationFrame(() => {
      scrollCountryIntoCenter(selectedCountryIso);
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [
    filteredCountries,
    listViewportHeight,
    selectedCountryIso,
    showSearchControls,
  ]);

  if (!visible) return null;

  return (
    <div
      className="pointer-events-auto absolute bottom-12 right-5 top-[46%] z-30 hidden w-[clamp(200px,14vw,236px)] overflow-hidden rounded-[2rem] border border-transparent bg-black/20 shadow-[0_18px_42px_rgba(2,8,20,0.18)] backdrop-blur-md lg:flex"
      style={{
        WebkitMaskImage: panelVerticalFadeMask,
        maskImage: panelVerticalFadeMask,
      }}
    >
      <aside className="relative flex h-full w-full flex-col overflow-hidden bg-transparent">
        <div
          className={`relative z-10 rounded-t-[2rem] border-x border-t border-white/10 px-4 pt-5 ${
            showSearchControls ? "pb-1" : "pb-1"
          }`}
        >
          <div className="mb-2 flex items-center gap-1.5">
            <h2 className="text-sm font-semibold text-cyan-50">Countries</h2>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsSearchOpen((prev) => !prev)}
              aria-label={showSearchControls ? "검색 닫기" : "검색 열기"}
              title={showSearchControls ? "검색 닫기" : "검색 열기"}
              className="h-8 w-8 rounded-full border border-white/10 bg-black/35 p-0 text-cyan-100/78 shadow-[0_10px_24px_rgba(2,8,20,0.2)] backdrop-blur-md hover:bg-white/10 hover:text-cyan-50"
            >
              <Search className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div
            className={`overflow-hidden rounded-[1rem] border border-white/10 bg-black/32 shadow-[0_14px_30px_rgba(2,8,20,0.22)] backdrop-blur-md transition-all duration-300 ease-out ${
              showSearchControls
                ? "max-h-56 w-full p-1.5 opacity-100"
                : "max-h-0 w-full border-transparent bg-transparent p-0 opacity-0"
            }`}
          >
            {showSearchControls && (
              <div className="space-y-1">
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSearchMode("country")}
                    className={`h-6 flex-1 gap-1 rounded-md px-1.5 text-[10px] shadow-none ${
                      isCountryMode
                        ? "bg-cyan-400/14 text-cyan-100 hover:bg-cyan-400/18"
                        : "text-cyan-50/45 hover:bg-white/[0.06] hover:text-cyan-50/80"
                    }`}
                  >
                    <Flag className="h-3 w-3" />
                    국가
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSearchMode("place")}
                    className={`h-6 flex-1 gap-1 rounded-md px-1.5 text-[10px] shadow-none ${
                      !isCountryMode
                        ? "bg-cyan-400/14 text-cyan-100 hover:bg-cyan-400/18"
                        : "text-cyan-50/45 hover:bg-white/[0.06] hover:text-cyan-50/80"
                    }`}
                  >
                    <MapPinned className="h-3 w-3" />
                    장소
                  </Button>
                </div>

                <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/15 px-1.5">
                  <Search className="h-3 w-3 shrink-0 text-cyan-50/45" />
                  <Input
                    type="text"
                    value={activeQuery}
                    onChange={(e) => {
                      if (isCountryMode) {
                        onQueryChange(e.target.value);
                        return;
                      }
                      onPlaceQueryChange(e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (!isCountryMode && e.key === "Enter") onPlaceSearch();
                    }}
                    placeholder={placeholder}
                    className="h-7 rounded-none border-0 bg-transparent px-0 py-0 text-[11px] text-cyan-50 shadow-none backdrop-blur-none placeholder:text-[10px] placeholder:text-cyan-100/28 focus-visible:ring-0"
                  />
                  {!isCountryMode && (
                    <Button
                      type="button"
                      onClick={onPlaceSearch}
                      disabled={isPlaceSearching || !placeQuery.trim()}
                      variant="ghost"
                      size="sm"
                      className="h-6 rounded-none border-0 bg-transparent px-1 text-[10px] text-cyan-100 shadow-none backdrop-blur-none hover:bg-transparent hover:text-cyan-50"
                    >
                      이동
                    </Button>
                  )}
                </div>

                {!isCountryMode && placeSearchError && (
                  <p className="text-[10px] leading-tight text-rose-200/85">
                    {placeSearchError}
                  </p>
                )}

                {!isCountryMode && placeResults.length > 0 && (
                  <div
                    className="max-h-24 space-y-1 overflow-y-auto pr-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    style={{ msOverflowStyle: "none" }}
                  >
                    {placeResults.map((place) => {
                      const isSelected = selectedPlaceId === place.id;
                      return (
                        <Button
                          key={place.id}
                          type="button"
                          onClick={() => onPlaceFocus(place)}
                          variant={isSelected ? "secondary" : "ghost"}
                          size="sm"
                          className={`h-auto w-full flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-left transition-colors ${
                            isSelected
                              ? "justify-start border-cyan-300/15 bg-cyan-300/14 text-cyan-50 shadow-none hover:bg-cyan-300/18"
                              : "justify-start border-transparent bg-white/[0.03] text-cyan-50/85 shadow-none hover:bg-white/[0.08]"
                          }`}
                          title={place.address}
                        >
                          <p className="truncate text-[11px] font-medium">
                            {place.name}
                          </p>
                          <p className="truncate text-[10px] text-cyan-100/38">
                            {place.address}
                          </p>
                        </Button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="relative z-10 min-h-0 flex-1 overflow-hidden rounded-b-[2rem] border-b border-l border-r border-white/10 px-4 pb-3 pt-0">
          <div
            className="relative h-full w-full"
            style={{
              WebkitMaskImage: panelChannelMask,
              maskImage: panelChannelMask,
            }}
          >
            <div
              className="pointer-events-none absolute left-1 right-1 z-10 h-10 -translate-y-1/2 rounded-[1rem] border border-cyan-200/12 bg-[linear-gradient(to_left,rgba(125,211,252,0.03)_0%,rgba(125,211,252,0.08)_28%,rgba(125,211,252,0.18)_72%,rgba(125,211,252,0.07)_100%)] shadow-[0_0_24px_rgba(56,189,248,0.08)]"
              style={{ top: `${focusAnchorRatio * 100}%` }}
            />

            {filteredCountries.length === 0 ? (
              <div className="px-4 py-6 text-xs text-cyan-100/45">
                검색 결과가 없습니다.
              </div>
            ) : (
              <div
                ref={listContainerRef}
                className={`h-full overflow-y-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
                  showSearchControls ? "pt-0 pb-[34%]" : "pt-0 pb-[24%]"
                }`}
                style={{
                  msOverflowStyle: "none",
                  WebkitMaskImage: listFadeMask,
                  maskImage: listFadeMask,
                }}
              >
                {shouldShowCenterBuffer && (
                  <div aria-hidden style={{ height: topBufferHeight }} />
                )}
                {filteredCountries.map((country) => {
                  const iso = country.properties.ISO_A3;
                  const isSelected = selectedCountryIso === iso;
                  const isHoveredCountry = hoveredCountryIso === iso;

                  return (
                    <Button
                      key={iso}
                      ref={(node) => {
                        if (node) {
                          countryButtonRefs.current.set(iso, node);
                          return;
                        }
                        countryButtonRefs.current.delete(iso);
                      }}
                      type="button"
                      variant="ghost"
                      size="sm"
                      className={`mb-0.5 h-10 w-full rounded-[1rem] px-3 py-0 text-right transition-all duration-200 ${
                        isSelected
                          ? "justify-end bg-cyan-300/14 text-cyan-50 shadow-[0_0_18px_rgba(56,189,248,0.12)] hover:bg-cyan-300/16"
                          : isHoveredCountry
                            ? "justify-end bg-white/[0.08] text-cyan-50/92"
                            : "justify-end text-cyan-50/46 hover:bg-white/[0.05] hover:text-cyan-50/78"
                      }`}
                      onMouseEnter={() => {
                        if (isFocusTransitioning) return;
                        onCountryHover(country);
                      }}
                      onMouseLeave={() => {
                        if (isFocusTransitioning) return;
                        onCountryLeave();
                      }}
                      onClick={() => onCountryFocus(country)}
                    >
                      <div className="flex w-full min-w-0 flex-row-reverse items-center justify-start gap-2">
                        <span
                          className={`h-1 w-1 rounded-full transition-all ${
                            isSelected
                              ? "bg-cyan-200 shadow-[0_0_10px_rgba(165,243,252,0.8)]"
                              : isHoveredCountry
                                ? "bg-cyan-200/70"
                                : "bg-cyan-100/20"
                          }`}
                        />
                        <p className="truncate text-right text-[12px] font-medium leading-tight tracking-[0.01em]">
                          {getLocalizedCountryName(country)}
                        </p>
                      </div>
                    </Button>
                  );
                })}
                {shouldShowCenterBuffer && (
                  <div aria-hidden style={{ height: bottomBufferHeight }} />
                )}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

type GlobeZoomBadgeProps = {
  visible: boolean;
  isIssuePanelOpen: boolean;
  zoomAltitude: number;
  isMapView: boolean;
  mapZoom: number | null;
  mapExitToGlobeZoom: number;
};

export function GlobeZoomBadge({
  visible,
  isIssuePanelOpen,
  zoomAltitude,
  isMapView,
  mapZoom,
  mapExitToGlobeZoom,
}: GlobeZoomBadgeProps) {
  if (!visible) return null;

  return (
    <div
      className={`absolute right-4 bottom-6 z-20 bg-card/80 border border-border rounded-xl px-4 py-3 backdrop-blur-md ${
        isIssuePanelOpen
          ? "lg:right-[calc(clamp(480px,44vw,760px)+220px)]"
          : "lg:right-[600px]"
      }`}
    >
      <div className="flex items-end gap-4">
        <div>
          <p className="text-xs text-muted-foreground">지구본 줌(고도)</p>
          <p className="text-lg font-semibold leading-tight text-foreground">
            {zoomAltitude.toFixed(2)}
          </p>
        </div>
        <div className="h-8 w-px bg-border" />
        <div>
          <p className="text-xs text-muted-foreground">지도 줌(2D)</p>
          <p className="text-lg font-semibold leading-tight text-foreground">
            {mapZoom !== null ? mapZoom.toFixed(1) : "-"}
          </p>
          <p className="text-[10px] leading-tight text-muted-foreground">
            {isMapView
              ? `${mapExitToGlobeZoom.toFixed(1)} 미만이면 3D로 복귀`
              : "2D에서 확대/축소 가능"}
          </p>
        </div>
      </div>
    </div>
  );
}

type GlobeBottomGuideProps = {
  visible: boolean;
};

export function GlobeBottomGuide({ visible }: GlobeBottomGuideProps) {
  if (!visible) return null;

  return (
    <div className="absolute bottom-6 left-6 z-10 lg:left-10">
      <p className="text-xs text-muted-foreground lg:text-sm">
        드래그로 회전 | 스크롤로 확대/축소
      </p>
    </div>
  );
}
