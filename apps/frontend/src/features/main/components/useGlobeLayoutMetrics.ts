import { useMemo } from "react";

const RIGHT_PANEL_WIDTH_CSS = "calc(clamp(480px, 44vw, 760px) + 24px)";

type UseGlobeLayoutMetricsParams = {
  isDesktopViewport: boolean;
  isIssuePanelOpen: boolean;
  isLanding: boolean;
  panelSelectedSubIssueId: string | null;
  viewportWidth: number;
};

export function useGlobeLayoutMetrics({
  isDesktopViewport,
  isIssuePanelOpen,
  isLanding,
  panelSelectedSubIssueId,
  viewportWidth,
}: UseGlobeLayoutMetricsParams) {
  return useMemo(() => {
    const shouldReserveIssueLane = Boolean(
      !isLanding && isDesktopViewport && isIssuePanelOpen,
    );
    const shouldReserveSubIssueLane = Boolean(
      shouldReserveIssueLane && panelSelectedSubIssueId,
    );
    const globeCanvasWidth = isLanding
      ? viewportWidth
      : Math.round(viewportWidth * 1.5);
    const centeredGlobeShiftPx = isLanding
      ? 0
      : Math.round((globeCanvasWidth - viewportWidth) / 2);
    const issueGlobeShiftPx = Math.round(viewportWidth * 0.6);
    const subIssueGlobeShiftPx = Math.round(viewportWidth * 0.8);
    const totalGlobeShiftPx = shouldReserveSubIssueLane
      ? subIssueGlobeShiftPx
      : shouldReserveIssueLane
        ? issueGlobeShiftPx
        : centeredGlobeShiftPx;

    return {
      globeCanvasWidth,
      rightPanelWidthCss: RIGHT_PANEL_WIDTH_CSS,
      totalGlobeShiftPx,
    };
  }, [
    isDesktopViewport,
    isIssuePanelOpen,
    isLanding,
    panelSelectedSubIssueId,
    viewportWidth,
  ]);
}
