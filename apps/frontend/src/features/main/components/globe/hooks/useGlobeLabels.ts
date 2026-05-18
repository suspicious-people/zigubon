"use client";

import {
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { getPolygonCenter } from "@/features/main/components/globe/lib/globe.helpers";
import type {
  CountryFeature,
  CountryIssueData,
  LabelData,
} from "@/features/main/components/globe/lib/globe.types";
import {
  clampGlobeLat,
  getRankedSubIssues,
  getSubIssueClusterFocusPoint,
  getSubIssueOrbitOffset,
  normalizeGlobeLng,
} from "@/features/main/components/globe/lib/globeSubIssueLayout";
import {
  getAngularDistanceDeg,
  type RenderPolygonFeature,
} from "@/features/main/components/globe/lib/globeVisualization.shared";
import { COUNTRY_TOP10_FOCUS_ALTITUDE } from "@/features/main/components/globe/lib/globeVisualization.config";

type UseGlobeLabelsParams = {
  isLanding: boolean;
  isCountryIssueVisible: boolean;
  isSubIssueZoomLevel: boolean;
  subIssueDensityLimit: number;
  hideMainIssueLabels: boolean;
  subIssueViewMode: "zoom" | "drilldown" | null;
  subIssueDrillDownAltitude: number;
  isKoreaSegmentationActive: boolean;
  countries: CountryFeature[];
  labelData: LabelData[];
  labelCenterByIso: Map<string, { lat: number; lng: number }>;
  viewCenter: { lat: number; lng: number };
  selectedCountry: CountryFeature | null;
  selectedCountryIssue: CountryIssueData | null;
  selectedIssueId: string | null;
  selectedSubIssueId: string | null;
  zoomAnchorIssueId: string | null;
  countryIssueByIso: Map<string, CountryIssueData>;
  countryNameByIso: Map<string, string>;
  koreaIssueRegions: RenderPolygonFeature[];
  koreaAllSubIssueRegions: RenderPolygonFeature[];
  koreaInteriorCenter: { lat: number; lng: number } | null;
  focusOnCoordinates: (
    lat: number,
    lng: number,
    altitude: number,
    duration?: number,
  ) => void;
  getSubIssueFocusAltitude: (country: CountryFeature | null) => number;
  getSubIssueBiasedLng: (lat: number, lng: number, altitude: number) => number;
  getUiBiasedLng: (lat: number, lng: number, altitude: number) => number;
  getLabelPointAlongArc: (
    center: { lng: number; lat: number },
    arc: number[][],
    ratio: number,
  ) => { lng: number; lat: number };
  setSelectedCountry: Dispatch<SetStateAction<CountryFeature | null>>;
  setSelectedIssueId: Dispatch<SetStateAction<string | null>>;
  setSelectedSubIssueId: Dispatch<SetStateAction<string | null>>;
  setZoomAnchorIssueId: Dispatch<SetStateAction<string | null>>;
  setLabelButtonHoverState: (hovered: boolean) => void;
  onIssueDrillDownStart: (issueId: string) => void;
  hideLabelsDuringTransition?: boolean;
};

const COUNTRY_TOP_ISSUE_LABEL_ALTITUDE = 0.115;
const COUNTRY_TOP_ISSUE_CONNECTOR_MID_ALTITUDE = 0.058;

type CountryTopIssueCalloutPosition = {
  anchorLat: number;
  anchorLng: number;
  lat: number;
  lng: number;
  horizontalDirection: -1 | 1;
  connectorPoints: LabelData["connectorPoints"];
};

const doCountryTopIssueCalloutsOverlap = (
  a: CountryTopIssueCalloutPosition,
  b: CountryTopIssueCalloutPosition,
) => {
  const latGap = Math.abs(a.lat - b.lat);
  const lngGap = Math.abs(normalizeGlobeLng(a.lng - b.lng));
  return latGap < 5.6 && lngGap < 20;
};

const resolveCountryTopIssueCalloutCollisions = (
  callouts: Array<CountryTopIssueCalloutPosition & { iso: string }>,
) => {
  const resolved = callouts.map((callout) => ({ ...callout }));

  for (let pass = 0; pass < 8; pass += 1) {
    let moved = false;

    for (let i = 0; i < resolved.length; i += 1) {
      for (let j = i + 1; j < resolved.length; j += 1) {
        const current = resolved[i];
        const next = resolved[j];
        const lngGap = Math.abs(normalizeGlobeLng(current.lng - next.lng));
        if (lngGap >= 20) continue;

        const latGap = Math.abs(current.lat - next.lat);
        const minimumGap =
          current.horizontalDirection === next.horizontalDirection ? 5.6 : 4.4;
        if (latGap >= minimumGap) continue;

        const push = (minimumGap - latGap) / 2 + 0.18;
        const currentGoesUp =
          current.lat > next.lat ||
          (current.lat === next.lat && current.iso.localeCompare(next.iso) < 0);
        const currentDirection = currentGoesUp ? 1 : -1;
        const nextDirection = -currentDirection;
        const nextCurrentLat = clampGlobeLat(
          current.lat + push * currentDirection,
        );
        const nextLat = clampGlobeLat(next.lat + push * nextDirection);

        if (nextCurrentLat !== current.lat || nextLat !== next.lat) {
          current.lat = nextCurrentLat;
          next.lat = nextLat;
          moved = true;
        }
      }
    }

    if (!moved) break;
  }

  return resolved.map((callout) => {
    const lngOffset = normalizeGlobeLng(callout.lng - callout.anchorLng);
    return {
      ...callout,
      connectorPoints: [
        [callout.anchorLat, callout.anchorLng, 0.004],
        [
          clampGlobeLat(
            callout.anchorLat + (callout.lat - callout.anchorLat) * 0.34,
          ),
          normalizeGlobeLng(callout.anchorLng + lngOffset * 0.48),
          COUNTRY_TOP_ISSUE_CONNECTOR_MID_ALTITUDE,
        ],
      ] as LabelData["connectorPoints"],
    };
  });
};

const getCountryTopIssueCalloutPosition = (
  lat: number,
  lng: number,
  iso: string,
  viewCenter: { lat: number; lng: number },
  horizontalDirectionOverride?: -1 | 1,
  distanceMultiplier = 1,
): CountryTopIssueCalloutPosition => {
  const seed = Array.from(iso).reduce(
    (sum, char) => sum + char.charCodeAt(0),
    0,
  );
  const lngDeltaFromView = normalizeGlobeLng(lng - viewCenter.lng);
  const horizontalDirection =
    horizontalDirectionOverride ?? (lngDeltaFromView >= 0 ? 1 : -1);
  const lngOffset =
    horizontalDirection * (8.5 + (seed % 3) * 1.25) * distanceMultiplier;
  const latOffset = ((seed % 5) - 2) * 1.05 + (lat - viewCenter.lat) * 0.08;
  const calloutLat = clampGlobeLat(lat + latOffset);
  const calloutLng = normalizeGlobeLng(lng + lngOffset);

  return {
    anchorLat: lat,
    anchorLng: lng,
    lat: calloutLat,
    lng: calloutLng,
    horizontalDirection,
    connectorPoints: [
      [lat, lng, 0.004],
      [
        clampGlobeLat(lat + (calloutLat - lat) * 0.34),
        normalizeGlobeLng(lng + lngOffset * 0.48),
        COUNTRY_TOP_ISSUE_CONNECTOR_MID_ALTITUDE,
      ],
    ] as LabelData["connectorPoints"],
  };
};

type TopIssueAnchorPosition = {
  lat: number;
  lng: number;
};

const getTopIssueCloudAnchor = (
  center: { lat: number; lng: number },
  index: number,
  totalCount: number,
): TopIssueAnchorPosition => {
  if (totalCount <= 1) {
    return {
      lat: clampGlobeLat(center.lat + 1.3),
      lng: normalizeGlobeLng(center.lng + 3.5),
    };
  }

  const seedAngle = ((index * 137.508 + totalCount * 11.3) * Math.PI) / 180;
  const ring = index % 3;
  const radius = 2.85 + ring * 0.42 + (index % 2) * 0.22;
  const verticalSquash = 0.72;
  const wobbleLat = Math.sin(seedAngle * 1.7) * 0.32;
  const wobbleLng = Math.cos(seedAngle * 1.35) * 0.36;

  return {
    lat: clampGlobeLat(
      center.lat + Math.sin(seedAngle) * radius * verticalSquash + wobbleLat,
    ),
    lng: normalizeGlobeLng(
      center.lng + Math.cos(seedAngle) * radius + wobbleLng,
    ),
  };
};

const resolveTopIssueAnchorCollisions = (
  anchors: Array<TopIssueAnchorPosition & { index: number }>,
) => {
  const resolved = anchors.map((anchor) => ({ ...anchor }));

  for (let pass = 0; pass < 9; pass += 1) {
    let moved = false;

    for (let i = 0; i < resolved.length; i += 1) {
      for (let j = i + 1; j < resolved.length; j += 1) {
        const current = resolved[i];
        const next = resolved[j];
        const latGap = Math.abs(current.lat - next.lat);
        const lngDelta = normalizeGlobeLng(current.lng - next.lng);
        const lngGap = Math.abs(lngDelta);
        if (latGap >= 1.9 || lngGap >= 6.2) continue;

        const latPush = (1.9 - latGap) * 0.24 + 0.04;
        const lngPush = (6.2 - lngGap) * 0.1 + 0.04;
        const currentLatDirection =
          current.lat > next.lat ||
          (current.lat === next.lat && current.index < next.index)
            ? 1
            : -1;
        const currentLngDirection =
          lngDelta >= 0 || (lngDelta === 0 && current.index < next.index)
            ? 1
            : -1;

        current.lat = clampGlobeLat(
          current.lat + latPush * currentLatDirection,
        );
        next.lat = clampGlobeLat(next.lat - latPush * currentLatDirection);
        current.lng = normalizeGlobeLng(
          current.lng + lngPush * currentLngDirection,
        );
        next.lng = normalizeGlobeLng(next.lng - lngPush * currentLngDirection);
        moved = true;
      }
    }

    if (!moved) break;
  }

  return resolved;
};

export function useGlobeLabels({
  isLanding,
  isCountryIssueVisible,
  isSubIssueZoomLevel,
  subIssueDensityLimit,
  hideMainIssueLabels,
  subIssueViewMode,
  subIssueDrillDownAltitude,
  isKoreaSegmentationActive,
  countries,
  labelData,
  labelCenterByIso,
  viewCenter,
  selectedCountry,
  selectedCountryIssue,
  selectedIssueId,
  selectedSubIssueId,
  zoomAnchorIssueId,
  countryIssueByIso,
  countryNameByIso,
  koreaIssueRegions,
  koreaAllSubIssueRegions,
  koreaInteriorCenter,
  focusOnCoordinates,
  getSubIssueFocusAltitude,
  getSubIssueBiasedLng,
  getUiBiasedLng,
  getLabelPointAlongArc,
  setSelectedCountry,
  setSelectedIssueId,
  setSelectedSubIssueId,
  setZoomAnchorIssueId,
  setLabelButtonHoverState,
  onIssueDrillDownStart,
  hideLabelsDuringTransition = false,
}: UseGlobeLabelsParams) {
  const topIssueAnchors = useMemo(() => {
    if (!selectedCountry || !selectedCountryIssue) return [];

    const iso = selectedCountry.properties.ISO_A3;
    const center =
      labelCenterByIso.get(iso) ?? getPolygonCenter(selectedCountry);
    const topIssues = selectedCountryIssue.issues.slice(0, 10);
    const anchors = resolveTopIssueAnchorCollisions(
      topIssues.map((_, index) => ({
        ...getTopIssueCloudAnchor(center, index, topIssues.length),
        index,
      })),
    );

    return topIssues.map((issue, index) => {
      const anchor = anchors[index];

      return {
        issue,
        index,
        rankWeight:
          topIssues.length <= 1
            ? 1
            : 1 - index / Math.max(topIssues.length - 1, 1),
        lat: anchor.lat,
        lng: anchor.lng,
      };
    });
  }, [labelCenterByIso, selectedCountry, selectedCountryIssue]);

  const issueLabels = useMemo(() => {
    if (!isCountryIssueVisible) return [];
    if (isKoreaSegmentationActive) return [];
    if (!selectedCountry) return [];

    const iso = selectedCountry.properties.ISO_A3;
    return topIssueAnchors.map(({ issue, index, lat, lng, rankWeight }) => ({
      id: `${iso}-${issue.id}`,
      lat,
      lng,
      issueTitle: issue.title,
      iso,
      kind: "issue" as const,
      issueId: issue.id,
      rankWeight,
      displayRank: index + 1,
      firstDetectedAt: issue.firstDetectedAt ?? null,
      lastDetectedAt: issue.lastDetectedAt ?? null,
      referenceTimeIso: selectedCountryIssue?.pipelineRun?.runAt ?? null,
    }));
  }, [
    isCountryIssueVisible,
    isKoreaSegmentationActive,
    selectedCountry,
    selectedCountryIssue?.pipelineRun?.runAt,
    topIssueAnchors,
  ]);

  const nearestIssueAnchor = useMemo(() => {
    if (!isSubIssueZoomLevel || topIssueAnchors.length === 0) return null;

    return topIssueAnchors.reduce<(typeof topIssueAnchors)[number] | null>(
      (nearest, anchor) => {
        if (!nearest) return anchor;

        const nearestDistance = getAngularDistanceDeg(viewCenter, {
          lat: nearest.lat,
          lng: nearest.lng,
        });
        const anchorDistance = getAngularDistanceDeg(viewCenter, {
          lat: anchor.lat,
          lng: anchor.lng,
        });

        return anchorDistance < nearestDistance ? anchor : nearest;
      },
      null,
    );
  }, [isSubIssueZoomLevel, topIssueAnchors, viewCenter]);

  const [lockedZoomIssueId, setLockedZoomIssueId] = useState<string | null>(
    null,
  );
  const topIssueIds = useMemo(
    () =>
      selectedCountryIssue?.issues.slice(0, 10).map((issue) => issue.id) ?? [],
    [selectedCountryIssue],
  );
  const validZoomAnchorIssueId =
    zoomAnchorIssueId && topIssueIds.includes(zoomAnchorIssueId)
      ? zoomAnchorIssueId
      : null;

  useEffect(() => {
    const shouldLockZoomIssue =
      isCountryIssueVisible &&
      isSubIssueZoomLevel &&
      !selectedSubIssueId &&
      subIssueViewMode !== "drilldown" &&
      topIssueIds.length > 0;

    if (!shouldLockZoomIssue) {
      if (lockedZoomIssueId) setLockedZoomIssueId(null);
      return;
    }

    if (lockedZoomIssueId && topIssueIds.includes(lockedZoomIssueId)) return;

    const nextIssueId =
      validZoomAnchorIssueId ??
      nearestIssueAnchor?.issue.id ??
      topIssueIds[0] ??
      null;
    if (nextIssueId && nextIssueId !== lockedZoomIssueId) {
      setLockedZoomIssueId(nextIssueId);
    }
  }, [
    isCountryIssueVisible,
    isSubIssueZoomLevel,
    lockedZoomIssueId,
    nearestIssueAnchor?.issue.id,
    selectedSubIssueId,
    subIssueViewMode,
    topIssueIds,
    validZoomAnchorIssueId,
  ]);

  const unlockedNearestIssueId = lockedZoomIssueId
    ? null
    : (nearestIssueAnchor?.issue.id ?? null);

  const selectedIssueSubLabels = useMemo(() => {
    if (!isCountryIssueVisible || !isSubIssueZoomLevel) return [];
    if (subIssueDensityLimit <= 0) return [];
    if (isKoreaSegmentationActive) return [];
    if (!selectedCountry || !selectedCountryIssue) return [];

    const topIssues = selectedCountryIssue.issues.slice(0, 10);
    const visualIssueId =
      subIssueViewMode === "drilldown" || selectedSubIssueId
        ? selectedIssueId
        : (lockedZoomIssueId ??
          validZoomAnchorIssueId ??
          unlockedNearestIssueId ??
          topIssues[0]?.id ??
          null);
    const activeIssue =
      topIssues.find((issue) => issue.id === visualIssueId) ??
      topIssues[0] ??
      null;
    const targetIssues = activeIssue ? [activeIssue] : [];
    if (targetIssues.length === 0) return [];

    const countryCenter =
      labelCenterByIso.get(selectedCountry.properties.ISO_A3) ??
      getPolygonCenter(selectedCountry);
    const anchorByIssueId = new Map(
      topIssueAnchors.map((anchor) => [
        anchor.issue.id,
        {
          lat: anchor.lat,
          lng: anchor.lng,
          index: anchor.index,
          rankWeight: anchor.rankWeight,
        },
      ]),
    );
    const totalIssueCount = Math.max(topIssues.length, 1);
    return targetIssues.flatMap((issue) => {
      const rankedSubIssues = getRankedSubIssues(issue.subIssues);
      const densityLimit = Math.min(
        rankedSubIssues.length,
        Math.max(1, subIssueDensityLimit),
      );
      const visibleSubIssues = rankedSubIssues.slice(0, densityLimit);
      const activeSubIssue =
        selectedSubIssueId &&
        rankedSubIssues.find((subIssue) => subIssue.id === selectedSubIssueId);
      if (
        activeSubIssue &&
        !visibleSubIssues.some((subIssue) => subIssue.id === activeSubIssue.id)
      ) {
        visibleSubIssues.splice(
          Math.max(visibleSubIssues.length - 1, 0),
          visibleSubIssues.length > 0 ? 1 : 0,
          activeSubIssue,
        );
      }

      const anchor = anchorByIssueId.get(issue.id);
      const anchorLat = anchor?.lat ?? countryCenter.lat;
      const anchorLng = anchor?.lng ?? countryCenter.lng;
      const issueOrder = anchor?.index ?? 0;
      const issueRankWeight = anchor?.rankWeight ?? 0.5;
      const fallbackAngleBase = (Math.PI * 2 * issueOrder) / totalIssueCount;
      const outwardAngle =
        anchorLat === countryCenter.lat && anchorLng === countryCenter.lng
          ? fallbackAngleBase
          : Math.atan2(
              anchorLat - countryCenter.lat,
              anchorLng - countryCenter.lng,
            );
      const outwardLat = Math.sin(outwardAngle);
      const outwardLng = Math.cos(outwardAngle);
      const sideLat = Math.sin(outwardAngle + Math.PI / 2);
      const sideLng = Math.cos(outwardAngle + Math.PI / 2);
      return visibleSubIssues.map((subIssue, subIndex) => {
        const subIssueRankWeight =
          visibleSubIssues.length <= 1
            ? 1
            : 1 - subIndex / Math.max(visibleSubIssues.length - 1, 1);
        const { forward, side } = getSubIssueOrbitOffset(subIndex);
        const deltaLat = outwardLat * forward + sideLat * side;
        const deltaLng = outwardLng * forward + sideLng * side;
        const stemLat = clampGlobeLat(anchorLat + deltaLat * 0.28);
        const stemLng = normalizeGlobeLng(anchorLng + deltaLng * 0.28);
        const elbowLat = clampGlobeLat(anchorLat + deltaLat * 0.78);
        const elbowLng = normalizeGlobeLng(anchorLng + deltaLng * 0.78);
        const lat = clampGlobeLat(anchorLat + deltaLat);
        const lng = normalizeGlobeLng(anchorLng + deltaLng);

        return {
          id: `${selectedCountry.properties.ISO_A3}-${issue.id}-${subIssue.id}`,
          lat,
          lng,
          issueTitle: subIssue.title,
          iso: selectedCountry.properties.ISO_A3,
          kind: "subIssue" as const,
          issueId: issue.id,
          subIssueId: subIssue.id,
          rankWeight: Math.max(issueRankWeight * 0.72, subIssueRankWeight),
          firstDetectedAt: subIssue.firstDetectedAt ?? null,
          lastDetectedAt: subIssue.lastDetectedAt ?? null,
          referenceTimeIso: selectedCountryIssue.pipelineRun?.runAt ?? null,
          connectorPoints: [
            [stemLat, stemLng],
            [elbowLat, elbowLng],
          ],
          isActive: selectedSubIssueId === subIssue.id,
          onClick: () => {
            setSelectedIssueId(issue.id);
            setSelectedSubIssueId(subIssue.id);
            const targetAltitude = getSubIssueFocusAltitude(selectedCountry);
            focusOnCoordinates(
              lat,
              getSubIssueBiasedLng(lat, lng, targetAltitude),
              targetAltitude,
              700,
            );
          },
        } satisfies LabelData;
      });
    });
  }, [
    focusOnCoordinates,
    getSubIssueBiasedLng,
    getSubIssueFocusAltitude,
    isCountryIssueVisible,
    isKoreaSegmentationActive,
    isSubIssueZoomLevel,
    labelCenterByIso,
    lockedZoomIssueId,
    selectedCountry,
    selectedCountryIssue,
    selectedIssueId,
    selectedSubIssueId,
    subIssueViewMode,
    subIssueDensityLimit,
    topIssueAnchors,
    unlockedNearestIssueId,
    validZoomAnchorIssueId,
    setSelectedIssueId,
    setSelectedSubIssueId,
  ]);

  const koreaPolygonLabels = useMemo(() => {
    if (!isKoreaSegmentationActive) return [];

    if (isSubIssueZoomLevel && koreaAllSubIssueRegions.length > 0) {
      const issueCenter =
        koreaInteriorCenter ??
        (selectedCountry
          ? getPolygonCenter(selectedCountry)
          : { lat: 0, lng: 0 });
      return koreaAllSubIssueRegions.map((region) => {
        const arc = region.properties.__arc ?? [];
        const anchor = getLabelPointAlongArc(issueCenter, arc, 0.64);
        const issueId = region.properties.__issueId;
        const issue = selectedCountryIssue?.issues.find(
          (item) => item.id === issueId,
        );
        const subIssueId = region.properties.__subIssueId;
        const subIssue = issue?.subIssues.find(
          (item) => item.id === subIssueId,
        );
        return {
          id: `label-${subIssueId ?? region.properties.ISO_A3}`,
          lat: anchor.lat,
          lng: anchor.lng,
          issueTitle: subIssue?.title ?? "서브 이슈",
          iso: region.properties.ISO_A3,
          kind: "subIssue" as const,
          issueId,
          subIssueId,
          firstDetectedAt: subIssue?.firstDetectedAt ?? null,
          lastDetectedAt: subIssue?.lastDetectedAt ?? null,
          referenceTimeIso: selectedCountryIssue?.pipelineRun?.runAt ?? null,
          isActive: selectedSubIssueId === subIssueId,
          onClick: () => {
            if (!subIssueId || !issueId) return;
            setSelectedIssueId(issueId);
            setSelectedSubIssueId(subIssueId);
            const targetAltitude = getSubIssueFocusAltitude(selectedCountry);
            focusOnCoordinates(
              anchor.lat,
              getSubIssueBiasedLng(anchor.lat, anchor.lng, targetAltitude),
              targetAltitude,
              700,
            );
          },
        } satisfies LabelData;
      });
    }

    if (!selectedCountryIssue) return [];
    const countryCenter =
      koreaInteriorCenter ??
      (selectedCountry
        ? getPolygonCenter(selectedCountry)
        : { lat: 0, lng: 0 });
    return koreaIssueRegions.map((region, index) => {
      const arc = region.properties.__arc ?? [];
      const anchor = getLabelPointAlongArc(countryCenter, arc, 0.78);
      const issueId = region.properties.__issueId;
      const issue = selectedCountryIssue.issues.find(
        (item) => item.id === issueId,
      );
      return {
        id: `label-${issueId ?? region.properties.ISO_A3}-${index}`,
        lat: anchor.lat,
        lng: anchor.lng,
        issueTitle: issue?.title ?? "이슈",
        iso: region.properties.ISO_A3,
        kind: "issue" as const,
        issueId,
        firstDetectedAt: issue?.firstDetectedAt ?? null,
        lastDetectedAt: issue?.lastDetectedAt ?? null,
        referenceTimeIso: selectedCountryIssue?.pipelineRun?.runAt ?? null,
        isActive: selectedIssueId === issueId,
        onClick: () => {
          if (!issueId) return;
          onIssueDrillDownStart(issueId);
          setSelectedIssueId(issueId);
          setSelectedSubIssueId(null);
          focusOnCoordinates(
            anchor.lat,
            getUiBiasedLng(anchor.lat, anchor.lng, subIssueDrillDownAltitude),
            subIssueDrillDownAltitude,
            900,
          );
        },
      } satisfies LabelData;
    });
  }, [
    focusOnCoordinates,
    getLabelPointAlongArc,
    getSubIssueBiasedLng,
    getSubIssueFocusAltitude,
    getUiBiasedLng,
    isKoreaSegmentationActive,
    isSubIssueZoomLevel,
    koreaAllSubIssueRegions,
    koreaInteriorCenter,
    koreaIssueRegions,
    selectedCountry,
    selectedCountryIssue,
    selectedIssueId,
    selectedSubIssueId,
    setSelectedIssueId,
    setSelectedSubIssueId,
    onIssueDrillDownStart,
    subIssueDrillDownAltitude,
  ]);

  const globeIssueLabels = useMemo(
    () =>
      issueLabels.map((label) => ({
        ...label,
        isActive: selectedIssueId === label.issueId,
        onClick: () => {
          if (!label.issueId) return;
          const focusCountry =
            countries.find(
              (country) => country.properties.ISO_A3 === label.iso,
            ) ?? null;
          const topIssues = selectedCountryIssue?.issues.slice(0, 10) ?? [];
          const targetIssue =
            topIssues.find((issue) => issue.id === label.issueId) ?? null;
          const countryCenter =
            (focusCountry &&
              labelCenterByIso.get(focusCountry.properties.ISO_A3)) ??
            (focusCountry ? getPolygonCenter(focusCountry) : null);

          const isReturningToTopIssues =
            selectedIssueId === label.issueId &&
            (isSubIssueZoomLevel ||
              selectedSubIssueId !== null ||
              subIssueViewMode === "drilldown");
          if (isReturningToTopIssues && countryCenter) {
            setZoomAnchorIssueId(null);
            setSelectedCountry(focusCountry);
            setSelectedIssueId(null);
            setSelectedSubIssueId(null);
            focusOnCoordinates(
              countryCenter.lat,
              getUiBiasedLng(
                countryCenter.lat,
                countryCenter.lng,
                COUNTRY_TOP10_FOCUS_ALTITUDE,
              ),
              COUNTRY_TOP10_FOCUS_ALTITUDE,
              760,
            );
            return;
          }

          const issueOrder = Math.max(
            topIssues.findIndex((issue) => issue.id === label.issueId),
            0,
          );
          const focusPoint =
            countryCenter && targetIssue
              ? getSubIssueClusterFocusPoint({
                  anchorLat: label.lat,
                  anchorLng: label.lng,
                  countryCenter,
                  issueOrder,
                  totalIssueCount: Math.max(topIssues.length, 1),
                  subIssueCount: Math.min(targetIssue.subIssues.length, 10),
                })
              : { lat: label.lat, lng: label.lng };

          onIssueDrillDownStart(label.issueId);
          setZoomAnchorIssueId(label.issueId);
          setSelectedCountry(focusCountry);
          setSelectedIssueId(label.issueId);
          setSelectedSubIssueId(null);
          focusOnCoordinates(
            focusPoint.lat,
            getUiBiasedLng(
              focusPoint.lat,
              focusPoint.lng,
              subIssueDrillDownAltitude,
            ),
            subIssueDrillDownAltitude,
            900,
          );
        },
      })),
    [
      countries,
      focusOnCoordinates,
      getUiBiasedLng,
      isSubIssueZoomLevel,
      issueLabels,
      labelCenterByIso,
      onIssueDrillDownStart,
      selectedIssueId,
      selectedSubIssueId,
      selectedCountryIssue,
      setSelectedCountry,
      setSelectedIssueId,
      setSelectedSubIssueId,
      setZoomAnchorIssueId,
      subIssueViewMode,
      subIssueDrillDownAltitude,
    ],
  );

  const defaultCountryTopIssueLabels = useMemo(() => {
    const labelCalloutItems = labelData.flatMap((label) => {
      const countryIssue = countryIssueByIso.get(label.iso);
      if (!countryIssue) return [];

      const topIssue = countryIssue.issues[0] ?? null;
      if (!topIssue) return [];

      const countryName = countryNameByIso.get(label.iso) ?? label.iso;
      const preferredCallout = getCountryTopIssueCalloutPosition(
        label.lat,
        label.lng,
        label.iso,
        viewCenter,
      );
      return {
        countryIssue,
        countryName,
        label,
        preferredCallout,
        topIssue,
      };
    });

    const directionByIso = new Map<string, -1 | 1>(
      labelCalloutItems.map((item) => [
        item.label.iso,
        item.preferredCallout.horizontalDirection,
      ]),
    );
    const distanceMultiplierByIso = new Map<string, number>();

    for (let i = 0; i < labelCalloutItems.length; i += 1) {
      for (let j = i + 1; j < labelCalloutItems.length; j += 1) {
        const current = labelCalloutItems[i];
        const next = labelCalloutItems[j];
        if (
          !doCountryTopIssueCalloutsOverlap(
            current.preferredCallout,
            next.preferredCallout,
          )
        ) {
          continue;
        }

        const nextIsEast =
          normalizeGlobeLng(next.label.lng - current.label.lng) >= 0;
        const westIso = nextIsEast ? current.label.iso : next.label.iso;
        const eastIso = nextIsEast ? next.label.iso : current.label.iso;

        directionByIso.set(westIso, -1);
        directionByIso.set(eastIso, 1);
        distanceMultiplierByIso.set(
          westIso,
          Math.max(distanceMultiplierByIso.get(westIso) ?? 1, 1.85),
        );
        distanceMultiplierByIso.set(
          eastIso,
          Math.max(distanceMultiplierByIso.get(eastIso) ?? 1, 1.85),
        );
      }
    }

    const resolvedCalloutsByIso = new Map(
      resolveCountryTopIssueCalloutCollisions(
        labelCalloutItems.map(({ label }) => {
          const callout = getCountryTopIssueCalloutPosition(
            label.lat,
            label.lng,
            label.iso,
            viewCenter,
            directionByIso.get(label.iso),
            distanceMultiplierByIso.get(label.iso) ?? 1,
          );

          return {
            ...callout,
            iso: label.iso,
          };
        }),
      ).map((callout) => [callout.iso, callout] as const),
    );

    return labelCalloutItems.map(
      ({ countryIssue, countryName, label, topIssue }) => {
        const pipelineRunKey =
          countryIssue.pipelineRun?.id ??
          countryIssue.pipelineRun?.runAt ??
          "latest";
        const callout =
          resolvedCalloutsByIso.get(label.iso) ??
          getCountryTopIssueCalloutPosition(
            label.lat,
            label.lng,
            label.iso,
            viewCenter,
            directionByIso.get(label.iso),
            distanceMultiplierByIso.get(label.iso) ?? 1,
          );
        const focusCountry =
          countries.find(
            (country) => country.properties.ISO_A3 === label.iso,
          ) ?? null;
        const targetIssueId = countryIssue.issues[0]?.id ?? null;

        return {
          ...label,
          id: `${label.iso}-top-${pipelineRunKey}-${topIssue.id}`,
          lat: callout.lat,
          lng: callout.lng,
          issueTitle: topIssue.title,
          countryName,
          topIssueTitle: topIssue.title,
          altitude: COUNTRY_TOP_ISSUE_LABEL_ALTITUDE,
          firstDetectedAt: topIssue.firstDetectedAt ?? null,
          lastDetectedAt: topIssue.lastDetectedAt ?? null,
          referenceTimeIso: countryIssue.pipelineRun?.runAt ?? null,
          connectorPoints: callout.connectorPoints,
          kind: "countryTopIssue" as const,
          onClick: () => {
            if (!focusCountry || !targetIssueId) return;
            const countryCenter =
              labelCenterByIso.get(focusCountry.properties.ISO_A3) ??
              getPolygonCenter(focusCountry);

            setSelectedCountry(focusCountry);
            setSelectedIssueId(targetIssueId);
            setSelectedSubIssueId(null);
            setZoomAnchorIssueId(targetIssueId);
            focusOnCoordinates(
              countryCenter.lat,
              getUiBiasedLng(
                countryCenter.lat,
                countryCenter.lng,
                COUNTRY_TOP10_FOCUS_ALTITUDE,
              ),
              COUNTRY_TOP10_FOCUS_ALTITUDE,
              820,
            );
          },
        } satisfies LabelData;
      },
    );
  }, [
    countries,
    countryIssueByIso,
    countryNameByIso,
    focusOnCoordinates,
    getUiBiasedLng,
    labelCenterByIso,
    labelData,
    setSelectedCountry,
    setSelectedIssueId,
    setSelectedSubIssueId,
    setZoomAnchorIssueId,
    viewCenter,
  ]);

  const baseDisplayLabels = useMemo(() => {
    if (isLanding) return [];
    if (hideLabelsDuringTransition) return [];
    if (!isCountryIssueVisible) {
      return hideMainIssueLabels ? [] : defaultCountryTopIssueLabels;
    }
    if (isKoreaSegmentationActive) return koreaPolygonLabels;
    if (isSubIssueZoomLevel && selectedIssueSubLabels.length > 0) {
      const activeIssueId =
        selectedIssueSubLabels[0]?.issueId ?? selectedIssueId;
      return [
        ...globeIssueLabels.map((label) => ({
          ...label,
          isActive: label.issueId === activeIssueId,
        })),
        ...selectedIssueSubLabels,
      ];
    }
    return globeIssueLabels;
  }, [
    defaultCountryTopIssueLabels,
    globeIssueLabels,
    hideLabelsDuringTransition,
    hideMainIssueLabels,
    isCountryIssueVisible,
    isKoreaSegmentationActive,
    isLanding,
    isSubIssueZoomLevel,
    koreaPolygonLabels,
    selectedIssueId,
    selectedIssueSubLabels,
  ]);

  const displayLabels = useMemo(
    () =>
      baseDisplayLabels.map((label): LabelData => {
        if (!label.onClick) return label;
        if (label.kind !== "countryTopIssue") {
          return label;
        }

        return {
          ...label,
          onHoverStart: () => setLabelButtonHoverState(true),
          onHoverEnd: () => setLabelButtonHoverState(false),
        };
        if (label.kind === "countryTopIssue") {
          return {
            ...label,
            onHoverStart: () => setLabelButtonHoverState(true),
            onHoverEnd: () => setLabelButtonHoverState(false),
          };
        }
        if (label.kind === "issue" || label.kind === "subIssue") {
          return label;
        }
        return label;
      }),
    [baseDisplayLabels, setLabelButtonHoverState],
  );

  return {
    issueLabels,
    displayLabels,
  };
}
