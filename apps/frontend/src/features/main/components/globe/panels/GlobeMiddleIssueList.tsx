import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { ArrowLeft } from "lucide-react";
import type {
  CountryIssueFeedStatus,
  CountryIssueData,
  IssueData,
} from "@/features/main/components/globe/lib/globe.types";
import { getIssueFreshnessMeta } from "@/features/main/components/globe/lib/issueFreshness";
import { sortSummaryReadyItemsForPanel } from "@/features/main/components/globe/lib/summaryPresentation";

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
  issueFeedStatus?: CountryIssueFeedStatus;
};

const ISSUE_LIST_TITLE_PREVIEW_LENGTH = 17;

function getTextPreview(value: string, maxLength: number) {
  const characters = Array.from(value.trim());

  if (characters.length <= maxLength) {
    return value;
  }

  return `${characters.slice(0, maxLength).join("").trimEnd()}...`;
}

function getIssueFeedStatusTitle(status: CountryIssueFeedStatus | undefined) {
  if (status?.kind === "not-found") return "아직 지원하지 않는 국가예요";
  if (status?.kind === "empty") return "아직 이슈가 없어요";
  if (status?.kind === "error") return "이슈를 불러오지 못했어요";
  return "아직 보여드릴 이슈가 없어요";
}

function getIssueFeedStatusMessage(status: CountryIssueFeedStatus | undefined) {
  if (status?.kind === "not-found") {
    return (
      status.message ??
      "아직 이 국가의 이슈 데이터를 준비하지 못했어요. 다른 국가를 선택해 보세요."
    );
  }

  return status?.message ?? "지금은 이 국가에 대해 보여드릴 이슈가 없습니다.";
}

function IssueFreshnessBadge({
  item,
  referenceIso,
}: {
  item: {
    firstDetectedAt?: string | null;
    lastDetectedAt?: string | null;
  };
  referenceIso?: string | null;
}) {
  const meta = getIssueFreshnessMeta(item, referenceIso);
  if (!meta.label) return null;

  return (
    <span
      title={meta.title ?? undefined}
      className={`inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[9px] font-extrabold leading-none tracking-[0.08em] ${
        meta.isNew
          ? "border-teal-200/50 bg-teal-300/12 text-teal-100 shadow-[0_0_14px_rgba(94,234,212,0.16)]"
          : "border-white/15 bg-white/[0.06] text-white/55"
      }`}
    >
      {meta.label}
    </span>
  );
}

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
  issueFeedStatus,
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
  const displayIssues = useMemo(
    () => sortSummaryReadyItemsForPanel(issues),
    [issues],
  );
  const issueDisplayRankById = useMemo(
    () => new Map(issues.map((issue, index) => [issue.id, index + 1])),
    [issues],
  );
  const activeIssueId = selectedIssueId ?? displayIssues[0]?.id ?? null;
  const activeIssue = useMemo(
    () =>
      issues.find((issue) => issue.id === activeIssueId) ??
      displayIssues[0] ??
      null,
    [activeIssueId, displayIssues, issues],
  );
  const shouldShowSubIssueList = Boolean(selectedSubIssueId && activeIssue);
  const subIssueListRightCss = `calc(${rightPanelWidthCss} - 24px)`;
  const subIssueListWidthCss = `min(456px, calc(100vw - ${subIssueListRightCss} - 32px))`;
  const referenceIso = selectedCountryIssue.pipelineRun?.runAt ?? null;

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
  ) => {
    const displaySubIssues = sortSummaryReadyItemsForPanel(issue.subIssues);
    const displayRank = issueDisplayRankById.get(issue.id);

    return (
      <>
        <button
          type="button"
          className="relative isolate z-10 mb-4 inline-flex h-8 w-10 items-center justify-center rounded-full border border-cyan-100/12 text-cyan-50/82 outline-none transition-all duration-200 before:absolute before:inset-0 before:-z-10 before:rounded-full before:bg-[linear-gradient(135deg,rgba(103,232,249,0.18),rgba(56,189,248,0.045)_46%,rgba(15,23,42,0.2))] before:shadow-[0_0_18px_rgba(34,211,238,0.12)] hover:border-cyan-100/28 hover:text-cyan-50 hover:before:bg-[linear-gradient(135deg,rgba(103,232,249,0.25),rgba(56,189,248,0.07)_46%,rgba(15,23,42,0.24))] focus-visible:ring-2 focus-visible:ring-cyan-200/40"
          aria-label="뒤로가기"
          title="뒤로가기"
          onClick={() => {
            if (showBackButton && isDetailMode) {
              onBackFromDetail();
              return;
            }
            onReturnToTop10();
          }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
        <div className="relative z-10 w-fit max-w-full px-1">
          <div className="relative min-w-[240px] max-w-[min(420px,calc(100vw-40px))] border-l border-cyan-100/18 bg-[linear-gradient(90deg,rgba(19,34,43,0.88)_0%,rgba(35,48,51,0.72)_48%,rgba(9,18,29,0.42)_100%)] px-5 pb-3 pt-2 shadow-[0_18px_42px_rgba(0,0,0,0.34)]">
            <span className="inline-flex max-w-full items-center rounded-full border border-cyan-100/44 px-2.5 py-0.5 text-xs font-extrabold leading-none text-cyan-50/90 shadow-[0_0_10px_rgba(186,230,253,0.16)]">
              <span className="truncate">TOP {displayRank ?? "-"}</span>
            </span>
            <p className="mt-2 max-w-full truncate text-lg font-extrabold leading-tight text-white drop-shadow-[0_3px_4px_rgba(0,0,0,0.78)]">
              {issue.title}
            </p>
            <div className="mt-3 h-px w-full bg-gradient-to-r from-cyan-100/90 via-cyan-200/60 to-transparent shadow-[0_0_12px_rgba(103,232,249,0.3)]" />
          </div>
        </div>
        <div
          ref={floatingListRef}
          className="relative z-10 mt-6 max-h-[54vh] cursor-grab overflow-y-auto px-1 active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onPointerDown={handleFloatingListPointerDown}
          onPointerMove={handleFloatingListPointerMove}
          onPointerUp={handleFloatingListPointerEnd}
          onPointerCancel={handleFloatingListPointerEnd}
        >
          <div className="flex flex-col gap-5 py-2 pr-3">
            {displaySubIssues.map((subIssue, index) => {
              const isActive = subIssue.id === selectedSubIssueId;
              const middleIndex = (displaySubIssues.length - 1) / 2;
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
                  className={`group relative flex w-full items-center gap-2 px-1 py-1 text-left transition-all duration-200 ${
                    isActive ? "z-10" : "hover:z-10"
                  }`}
                  style={{
                    transform: `translateX(${arcOffset + activeOffset}px) scale(${arcScale})`,
                    transformOrigin: "left center",
                  }}
                >
                  <span
                    className={`h-px w-8 shrink-0 bg-gradient-to-r from-transparent transition-opacity ${
                      isActive
                        ? "via-[rgba(107,251,254,0.96)] to-[rgba(107,251,254,0.14)] opacity-100"
                        : "via-[rgba(107,251,254,0.38)] to-[rgba(107,251,254,0.06)] opacity-70 group-hover:opacity-100"
                    }`}
                  />
                  <span
                    className={`min-w-0 w-[216px] max-w-[calc(100%-7rem)] truncate text-base leading-6 transition-all ${
                      isActive
                        ? "font-semibold text-cyan-50 [text-shadow:0_0_42px_rgba(103,232,249,0.68),0_0_72px_rgba(103,232,249,0.34)]"
                        : "text-cyan-50/76 drop-shadow-[0_0_10px_rgba(103,232,249,0.16)] group-hover:text-cyan-50 group-hover:drop-shadow-[0_0_14px_rgba(103,232,249,0.34)]"
                    }`}
                  >
                    {subIssue.title}
                  </span>
                  <IssueFreshnessBadge
                    item={subIssue}
                    referenceIso={referenceIso}
                  />
                  <span
                    className={`h-px w-4 shrink-0 bg-gradient-to-r from-[rgba(107,251,254,0.08)] to-transparent transition-opacity ${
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
  };

  return (
    <div
      className={`absolute top-1/2 -translate-y-1/2 z-30 p-6 lg:flex flex-col gap-6 pointer-events-none ${
        shouldShowSubIssueList ? "" : "w-[320px]"
      }`}
      style={{
        right: shouldShowSubIssueList
          ? subIssueListRightCss
          : rightPanelWidthCss,
        width: shouldShowSubIssueList ? subIssueListWidthCss : undefined,
      }}
    >
      <div
        className={
          shouldShowSubIssueList
            ? "pointer-events-auto relative flex max-h-[76vh] flex-col overflow-visible bg-transparent p-0"
            : "themed-scrollbar pointer-events-auto flex max-h-[72vh] flex-col gap-3 overflow-y-auto pr-1"
        }
      >
        {shouldShowSubIssueList && activeIssue ? (
          renderFloatingSubIssueList(activeIssue, true)
        ) : (
          <>
            <div className="rounded-xl border border-sky-200/20 bg-[rgb(15_23_42/0.82)] px-3 py-2">
              <p className="text-[11px] uppercase tracking-[0.14em] text-sky-100/70">
                Top 10 메인 이슈
              </p>
              <p className="mt-1 text-xs text-sky-100/80">
                {issues.length > 0
                  ? "이슈를 선택하면 지구본 위에 연결된 서브이슈가 표시됩니다."
                  : getIssueFeedStatusMessage(issueFeedStatus)}
              </p>
              {issues.length === 0 ? (
                <p className="mt-2 text-xs font-semibold text-sky-50">
                  {getIssueFeedStatusTitle(issueFeedStatus)}
                </p>
              ) : null}
            </div>
            {displayIssues.map((issue, index) => {
              const isActive = issue.id === activeIssueId;
              const displayRank =
                issueDisplayRankById.get(issue.id) ?? index + 1;
              const displayTitle = getTextPreview(
                issue.title,
                ISSUE_LIST_TITLE_PREVIEW_LENGTH,
              );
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
                      {displayRank}
                    </span>
                    <span className="min-w-0 flex-[0_1_auto]">
                      <span
                        className={`block text-sm leading-5 ${
                          isActive
                            ? "font-semibold text-cyan-100"
                            : "text-white/85 group-hover:text-white"
                        }`}
                        title={issue.title}
                      >
                        {displayTitle}
                      </span>
                    </span>
                    <IssueFreshnessBadge
                      item={issue}
                      referenceIso={referenceIso}
                    />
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
