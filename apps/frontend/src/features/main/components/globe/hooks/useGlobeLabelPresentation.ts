import { useMemo } from "react";
import type {
  CountryOutlinePath,
  GlobePathPoint,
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

const SUB_ISSUE_LINK_LABEL_EDGE_RATIO = 0.96;
const SUB_ISSUE_LABEL_COLLISION_PASSES = 6;
const SUB_ISSUE_LABEL_MIN_LAT_GAP = 0.58;
const SUB_ISSUE_ISSUE_LABEL_MIN_LAT_GAP = 0.76;

type UseGlobeLabelPresentationParams = {
  displayLabels: LabelData[];
  isSubIssueZoomLevel: boolean;
  selectedIssue: IssueData | null;
  selectedIssueId: string | null;
  zoomAltitude: number;
};

function normalizeLongitude(value: number) {
  if (!Number.isFinite(value)) return 0;
  return ((((value + 180) % 360) + 360) % 360) - 180;
}

function getShortestLongitudeDelta(from: number, to: number) {
  const delta = normalizeLongitude(to) - normalizeLongitude(from);
  if (delta > 180) return delta - 360;
  if (delta < -180) return delta + 360;
  return delta;
}

function getSubIssueLinkEdgePoint(
  previousPoint: GlobePathPoint | undefined,
  label: LabelData,
): GlobePathPoint {
  if (!previousPoint) return [label.lat, label.lng];

  const [previousLat, previousLng] = previousPoint;
  const lat =
    previousLat + (label.lat - previousLat) * SUB_ISSUE_LINK_LABEL_EDGE_RATIO;
  const lng = normalizeLongitude(
    previousLng +
      getShortestLongitudeDelta(previousLng, label.lng) *
        SUB_ISSUE_LINK_LABEL_EDGE_RATIO,
  );

  return [lat, lng];
}

function getLabelLngCollisionWindow(label: LabelData) {
  const visualScale = Math.max(0.86, label.visualScale ?? 1);
  const titleWeight = Math.min(14, Math.max(6, label.issueTitle.length * 0.42));
  const kindWeight =
    label.kind === "subIssue" ? 10 : label.kind === "issue" ? 8 : 6;

  return Math.min(24, (titleWeight + kindWeight) * (visualScale / 1.95));
}

function getSubIssueLabelMinLatGap(a: LabelData, b: LabelData) {
  const averageScale = ((a.visualScale ?? 1) + (b.visualScale ?? 1)) / 2;
  const baseGap =
    a.kind === "subIssue" && b.kind === "subIssue"
      ? SUB_ISSUE_LABEL_MIN_LAT_GAP
      : SUB_ISSUE_ISSUE_LABEL_MIN_LAT_GAP;

  return baseGap + Math.max(0, averageScale - 2) * 0.16;
}

function areLabelsInSameHorizontalBand(a: LabelData, b: LabelData) {
  const lngGap = Math.abs(getShortestLongitudeDelta(a.lng, b.lng));
  const collisionWindow =
    (getLabelLngCollisionWindow(a) + getLabelLngCollisionWindow(b)) / 2;

  return lngGap < collisionWindow;
}

function getStableLatDirection(a: LabelData, b: LabelData, fallback: number) {
  if (a.lat !== b.lat) return a.lat > b.lat ? 1 : -1;
  return fallback % 2 === 0 ? 1 : -1;
}

function moveLabelLat(label: LabelData, amount: number) {
  return {
    ...label,
    lat: Math.max(-82, Math.min(82, label.lat + amount)),
  };
}

function resolveSubIssueLabelCollisions(labels: LabelData[]) {
  const subIssueIndexes = labels.reduce<number[]>((indexes, label, index) => {
    if (label.kind === "subIssue") indexes.push(index);
    return indexes;
  }, []);

  if (subIssueIndexes.length <= 1) return labels;

  const resolved = labels.map((label) => ({ ...label }));
  const issueIndexes = resolved.reduce<number[]>((indexes, label, index) => {
    if (label.kind === "issue") indexes.push(index);
    return indexes;
  }, []);

  for (let pass = 0; pass < SUB_ISSUE_LABEL_COLLISION_PASSES; pass += 1) {
    let moved = false;

    for (let aIndex = 0; aIndex < subIssueIndexes.length; aIndex += 1) {
      for (
        let bIndex = aIndex + 1;
        bIndex < subIssueIndexes.length;
        bIndex += 1
      ) {
        const currentIndex = subIssueIndexes[aIndex];
        const nextIndex = subIssueIndexes[bIndex];
        const current = resolved[currentIndex];
        const next = resolved[nextIndex];

        if (!areLabelsInSameHorizontalBand(current, next)) continue;

        const latGap = Math.abs(current.lat - next.lat);
        const minGap = getSubIssueLabelMinLatGap(current, next);
        if (latGap >= minGap) continue;

        const push = (minGap - latGap) / 2 + 0.08;
        const direction = getStableLatDirection(current, next, aIndex);
        resolved[currentIndex] = moveLabelLat(current, push * direction);
        resolved[nextIndex] = moveLabelLat(next, -push * direction);
        moved = true;
      }
    }

    for (const subIssueIndex of subIssueIndexes) {
      for (const issueIndex of issueIndexes) {
        const subIssueLabel = resolved[subIssueIndex];
        const issueLabel = resolved[issueIndex];
        if (subIssueLabel.issueId !== issueLabel.issueId) continue;
        if (!areLabelsInSameHorizontalBand(subIssueLabel, issueLabel)) continue;

        const latGap = Math.abs(subIssueLabel.lat - issueLabel.lat);
        const minGap = getSubIssueLabelMinLatGap(subIssueLabel, issueLabel);
        if (latGap >= minGap) continue;

        const direction = getStableLatDirection(
          subIssueLabel,
          issueLabel,
          subIssueIndex,
        );
        resolved[subIssueIndex] = moveLabelLat(
          subIssueLabel,
          (minGap - latGap + 0.1) * direction,
        );
        moved = true;
      }
    }

    if (!moved) break;
  }

  return resolved;
}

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
    return 1.74 + Math.pow(zoomProgress, 0.72) * 0.28;
  }, [zoomAltitude]);

  const baseScaledDisplayLabels = useMemo(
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

  const scaledDisplayLabels = useMemo(
    () =>
      isSubIssueZoomLevel
        ? resolveSubIssueLabelCollisions(baseScaledDisplayLabels)
        : baseScaledDisplayLabels,
    [baseScaledDisplayLabels, isSubIssueZoomLevel],
  );

  const subIssueConnectionPaths = useMemo<CountryOutlinePath[]>(() => {
    if (!isSubIssueZoomLevel) return [];

    const activeIssueId =
      scaledDisplayLabels.find((label) => label.kind === "subIssue")?.issueId ??
      selectedIssueId ??
      selectedIssue?.id ??
      null;
    const activeIssueLabel =
      scaledDisplayLabels.find(
        (label) => label.kind === "issue" && label.issueId === activeIssueId,
      ) ??
      scaledDisplayLabels.find((label) => label.kind === "issue") ??
      null;

    if (!activeIssueLabel?.issueId) return [];

    return scaledDisplayLabels
      .filter(
        (label) =>
          label.kind === "subIssue" &&
          label.issueId === activeIssueLabel.issueId,
      )
      .map((label) => {
        const issuePoint = [
          activeIssueLabel.lat,
          activeIssueLabel.lng,
        ] as GlobePathPoint;

        return {
          id: `sub-link-${activeIssueLabel.id}-${label.id}`,
          kind: "subIssueLink" as const,
          points: [issuePoint, getSubIssueLinkEdgePoint(issuePoint, label)],
        };
      });
  }, [
    scaledDisplayLabels,
    isSubIssueZoomLevel,
    selectedIssue?.id,
    selectedIssueId,
  ]);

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
