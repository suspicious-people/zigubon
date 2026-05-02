import { useMemo } from "react";
import type {
  CountryOutlinePath,
  IssueData,
  LabelData,
} from "@/features/main/components/globe/lib/globe.types";
import {
  LABEL_SCALE_MAX_ALTITUDE,
  LABEL_SCALE_MIN_ALTITUDE,
  SUB_ISSUE_LABEL_SCALE_MAX,
  SUB_ISSUE_LABEL_SCALE_MIN_ALTITUDE,
  SUB_ISSUE_ZOOM_THRESHOLD,
} from "@/features/main/components/globe/lib/globeVisualization.config";

type UseGlobeLabelPresentationParams = {
  displayLabels: LabelData[];
  isSubIssueZoomLevel: boolean;
  selectedIssue: IssueData | null;
  selectedIssueId: string | null;
  zoomAltitude: number;
};

export function useGlobeLabelPresentation({
  displayLabels,
  isSubIssueZoomLevel,
  selectedIssue,
  selectedIssueId,
  zoomAltitude,
}: UseGlobeLabelPresentationParams) {
  const labelVisualScale = useMemo(() => {
    const clampedAltitude = Math.min(
      LABEL_SCALE_MAX_ALTITUDE,
      Math.max(LABEL_SCALE_MIN_ALTITUDE, zoomAltitude),
    );
    const zoomProgress =
      (LABEL_SCALE_MAX_ALTITUDE - clampedAltitude) /
      (LABEL_SCALE_MAX_ALTITUDE - LABEL_SCALE_MIN_ALTITUDE);
    return 0.9 + Math.pow(zoomProgress, 0.78) * 0.68;
  }, [zoomAltitude]);

  const subIssueLabelVisualScale = useMemo(() => {
    const clampedAltitude = Math.min(
      SUB_ISSUE_ZOOM_THRESHOLD,
      Math.max(SUB_ISSUE_LABEL_SCALE_MIN_ALTITUDE, zoomAltitude),
    );
    const zoomProgress =
      (SUB_ISSUE_ZOOM_THRESHOLD - clampedAltitude) /
      (SUB_ISSUE_ZOOM_THRESHOLD - SUB_ISSUE_LABEL_SCALE_MIN_ALTITUDE);
    return 2.08 + Math.pow(zoomProgress, 0.72) * 0.42;
  }, [zoomAltitude]);

  const scaledDisplayLabels = useMemo(
    () =>
      displayLabels.map((label) => {
        const visualScale =
          label.kind === "subIssue"
            ? subIssueLabelVisualScale
            : labelVisualScale * (label.kind === "issue" ? 1.06 : 1);
        return {
          ...label,
          visualScale: Math.min(
            label.kind === "subIssue" ? SUB_ISSUE_LABEL_SCALE_MAX : 1.72,
            Math.max(0.86, visualScale),
          ),
        };
      }),
    [displayLabels, labelVisualScale, subIssueLabelVisualScale],
  );

  const subIssueConnectionPaths = useMemo<CountryOutlinePath[]>(() => {
    if (!isSubIssueZoomLevel) return [];

    const activeIssueId =
      displayLabels.find((label) => label.kind === "subIssue")?.issueId ??
      selectedIssueId ??
      selectedIssue?.id ??
      null;
    const activeIssueLabel =
      displayLabels.find(
        (label) => label.kind === "issue" && label.issueId === activeIssueId,
      ) ??
      displayLabels.find((label) => label.kind === "issue") ??
      null;

    if (!activeIssueLabel?.issueId) return [];

    return displayLabels
      .filter(
        (label) =>
          label.kind === "subIssue" &&
          label.issueId === activeIssueLabel.issueId,
      )
      .map((label) => ({
        id: `sub-link-${activeIssueLabel.id}-${label.id}`,
        kind: "subIssueLink" as const,
        points: [
          [activeIssueLabel.lat, activeIssueLabel.lng],
          ...("connectorPoints" in label ? (label.connectorPoints ?? []) : []),
          [label.lat, label.lng],
        ],
      }));
  }, [displayLabels, isSubIssueZoomLevel, selectedIssue?.id, selectedIssueId]);

  const countryTopIssueCalloutPaths = useMemo<CountryOutlinePath[]>(
    () =>
      displayLabels
        .filter(
          (label) =>
            label.kind === "countryTopIssue" &&
            label.connectorPoints &&
            label.connectorPoints.length > 0,
        )
        .map((label) => ({
          id: `country-top-callout-${label.id}`,
          kind: "countryTopIssueCallout" as const,
          points: [
            ...(label.connectorPoints ?? []),
            [label.lat, label.lng, label.altitude ?? 0.115],
          ],
        })),
    [displayLabels],
  );

  return {
    scaledDisplayLabels,
    subIssueConnectionPaths,
    countryTopIssueCalloutPaths,
  };
}
