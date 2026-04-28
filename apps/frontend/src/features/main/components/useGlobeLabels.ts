"use client";

import { useMemo, type Dispatch, type SetStateAction } from "react";
import { getPolygonCenter } from "@/features/main/components/globe.helpers";
import type {
  CountryFeature,
  CountryIssueData,
  LabelData,
} from "@/features/main/components/globe.types";
import type { RenderPolygonFeature } from "@/features/main/components/globeVisualization.shared";

type UseGlobeLabelsParams = {
  isLanding: boolean;
  isCountryIssueVisible: boolean;
  isSubIssueZoomLevel: boolean;
  subIssueViewMode: "zoom" | "drilldown" | null;
  isKoreaSegmentationActive: boolean;
  countries: CountryFeature[];
  labelData: LabelData[];
  labelCenterByIso: Map<string, { lat: number; lng: number }>;
  selectedCountry: CountryFeature | null;
  selectedCountryIssue: CountryIssueData | null;
  selectedIssueId: string | null;
  selectedSubIssueId: string | null;
  countryNameByIso: Map<string, string>;
  countryTopIssueByIso: Map<string, string>;
  koreaIssueRegions: RenderPolygonFeature[];
  koreaAllSubIssueRegions: RenderPolygonFeature[];
  koreaInteriorCenter: { lat: number; lng: number } | null;
  focusOnCoordinates: (
    lat: number,
    lng: number,
    altitude: number,
    duration?: number,
  ) => void;
  getIssueFocusAltitude: (country: CountryFeature | null) => number;
  getSubIssueFocusAltitude: (country: CountryFeature | null) => number;
  getSubIssueBiasedLng: (lat: number, lng: number, altitude: number) => number;
  getUiBiasedLng: (lng: number, altitude: number) => number;
  getLabelPointAlongArc: (
    center: { lng: number; lat: number },
    arc: number[][],
    ratio: number,
  ) => { lng: number; lat: number };
  setSelectedCountry: Dispatch<SetStateAction<CountryFeature | null>>;
  setSelectedIssueId: Dispatch<SetStateAction<string | null>>;
  setSelectedSubIssueId: Dispatch<SetStateAction<string | null>>;
  setLabelButtonHoverState: (hovered: boolean) => void;
  hideLabelsDuringTransition?: boolean;
};

export function useGlobeLabels({
  isLanding,
  isCountryIssueVisible,
  isSubIssueZoomLevel,
  subIssueViewMode,
  isKoreaSegmentationActive,
  countries,
  labelData,
  labelCenterByIso,
  selectedCountry,
  selectedCountryIssue,
  selectedIssueId,
  selectedSubIssueId,
  countryNameByIso,
  countryTopIssueByIso,
  koreaIssueRegions,
  koreaAllSubIssueRegions,
  koreaInteriorCenter,
  focusOnCoordinates,
  getIssueFocusAltitude,
  getSubIssueFocusAltitude,
  getSubIssueBiasedLng,
  getUiBiasedLng,
  getLabelPointAlongArc,
  setSelectedCountry,
  setSelectedIssueId,
  setSelectedSubIssueId,
  setLabelButtonHoverState,
  hideLabelsDuringTransition = false,
}: UseGlobeLabelsParams) {
  const topIssueAnchors = useMemo(() => {
    if (!selectedCountry || !selectedCountryIssue) return [];

    const iso = selectedCountry.properties.ISO_A3;
    const center = labelCenterByIso.get(iso) ?? getPolygonCenter(selectedCountry);
    const topIssues = selectedCountryIssue.issues.slice(0, 10);
    const innerRingCount = Math.ceil(topIssues.length / 2);

    return topIssues.map((issue, index) => {
      const isOuterRing = index >= innerRingCount;
      const ringIndex = isOuterRing ? index - innerRingCount : index;
      const ringCount = isOuterRing
        ? Math.max(topIssues.length - innerRingCount, 1)
        : Math.max(innerRingCount, 1);
      const angleOffset = isOuterRing ? Math.PI / Math.max(ringCount, 2) : 0;
      const angle = (Math.PI * 2 * ringIndex) / ringCount + angleOffset;
      const radius = isOuterRing ? 3.5 : 2.35;

      return {
        issue,
        index,
        lat: center.lat + Math.sin(angle) * radius,
        lng: center.lng + Math.cos(angle) * radius,
      };
    });
  }, [labelCenterByIso, selectedCountry, selectedCountryIssue]);

  const issueLabels = useMemo(() => {
    if (!isCountryIssueVisible) return [];
    if (isKoreaSegmentationActive) return [];
    if (!selectedCountry) return [];

    const iso = selectedCountry.properties.ISO_A3;
    return topIssueAnchors.map(({ issue, lat, lng }) => ({
      id: `${iso}-${issue.id}`,
      lat,
      lng,
      issueTitle: issue.title,
      iso,
      kind: "issue" as const,
      issueId: issue.id,
    }));
  }, [isCountryIssueVisible, isKoreaSegmentationActive, selectedCountry, topIssueAnchors]);

  const selectedIssueSubLabels = useMemo(() => {
    if (!isCountryIssueVisible || !isSubIssueZoomLevel) return [];
    if (isKoreaSegmentationActive) return [];
    if (!selectedCountry || !selectedCountryIssue) return [];

    const topIssues = selectedCountryIssue.issues.slice(0, 10);
    const activeIssue =
      topIssues.find((issue) => issue.id === selectedIssueId) ?? topIssues[0] ?? null;
    const isZoomAggregatedMode = subIssueViewMode !== "drilldown";
    const targetIssues = isZoomAggregatedMode
      ? topIssues
      : activeIssue
        ? [activeIssue]
        : [];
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
        },
      ]),
    );
    const totalIssueCount = Math.max(topIssues.length, 1);
    const miniRingCapacity = 4;

    return targetIssues.flatMap((issue) => {
      const anchor = anchorByIssueId.get(issue.id);
      const anchorLat = anchor?.lat ?? countryCenter.lat;
      const anchorLng = anchor?.lng ?? countryCenter.lng;
      const issueOrder = anchor?.index ?? 0;
      const issueAngleBase = (Math.PI * 2 * issueOrder) / totalIssueCount;

      return issue.subIssues.map((subIssue, subIndex) => {
        const ringIndex = Math.floor(subIndex / miniRingCapacity);
        const indexInRing = subIndex % miniRingCapacity;
        const ringCount = Math.min(
          miniRingCapacity,
          issue.subIssues.length - ringIndex * miniRingCapacity,
        );
        const ringAngleOffset =
          ringIndex % 2 === 1 ? Math.PI / Math.max(ringCount, 2) : 0;
        const angle =
          issueAngleBase +
          (Math.PI * 2 * indexInRing) / Math.max(ringCount, 1) +
          ringAngleOffset;
        const radius = 0.38 + ringIndex * 0.2;
        const lat = anchorLat + Math.sin(angle) * radius;
        const lng = anchorLng + Math.cos(angle) * radius;

        return {
          id: `${selectedCountry.properties.ISO_A3}-${issue.id}-${subIssue.id}`,
          lat,
          lng,
          issueTitle: subIssue.title,
          iso: selectedCountry.properties.ISO_A3,
          kind: "subIssue" as const,
          issueId: issue.id,
          subIssueId: subIssue.id,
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
    selectedCountry,
    selectedCountryIssue,
    selectedIssueId,
    selectedSubIssueId,
    subIssueViewMode,
    topIssueAnchors,
    setSelectedIssueId,
    setSelectedSubIssueId,
  ]);

  const koreaPolygonLabels = useMemo(() => {
    if (!isKoreaSegmentationActive) return [];

    if (isSubIssueZoomLevel && koreaAllSubIssueRegions.length > 0) {
      const issueCenter =
        koreaInteriorCenter ??
        (selectedCountry ? getPolygonCenter(selectedCountry) : { lat: 0, lng: 0 });
      return koreaAllSubIssueRegions.map((region) => {
        const arc = region.properties.__arc ?? [];
        const anchor = getLabelPointAlongArc(issueCenter, arc, 0.64);
        const issueId = region.properties.__issueId;
        const issue = selectedCountryIssue?.issues.find((item) => item.id === issueId);
        const subIssueId = region.properties.__subIssueId;
        const subIssue = issue?.subIssues.find((item) => item.id === subIssueId);
        return {
          id: `label-${subIssueId ?? region.properties.ISO_A3}`,
          lat: anchor.lat,
          lng: anchor.lng,
          issueTitle: subIssue?.title ?? "서브 이슈",
          iso: region.properties.ISO_A3,
          kind: "subIssue" as const,
          issueId,
          subIssueId,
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
      (selectedCountry ? getPolygonCenter(selectedCountry) : { lat: 0, lng: 0 });
    return koreaIssueRegions.map((region, index) => {
      const arc = region.properties.__arc ?? [];
      const anchor = getLabelPointAlongArc(countryCenter, arc, 0.78);
      const issueId = region.properties.__issueId;
      const issue = selectedCountryIssue.issues.find((item) => item.id === issueId);
      return {
        id: `label-${issueId ?? region.properties.ISO_A3}-${index}`,
        lat: anchor.lat,
        lng: anchor.lng,
        issueTitle: issue?.title ?? "이슈",
        iso: region.properties.ISO_A3,
        kind: "issue" as const,
        issueId,
        isActive: selectedIssueId === issueId,
        onClick: () => {
          if (!issueId) return;
          setSelectedIssueId(issueId);
          setSelectedSubIssueId(null);
          const targetAltitude = getIssueFocusAltitude(selectedCountry);
          focusOnCoordinates(
            anchor.lat,
            getUiBiasedLng(anchor.lng, targetAltitude),
            targetAltitude,
            820,
          );
        },
      } satisfies LabelData;
    });
  }, [
    focusOnCoordinates,
    getIssueFocusAltitude,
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
  ]);

  const globeIssueLabels = useMemo(
    () =>
      issueLabels.map((label) => ({
        ...label,
        isActive: selectedIssueId === label.issueId,
        onClick: () => {
          const focusCountry =
            countries.find((country) => country.properties.ISO_A3 === label.iso) ??
            null;
          setSelectedCountry(focusCountry);
          setSelectedIssueId(label.issueId ?? null);
          setSelectedSubIssueId(null);
          const targetAltitude = getIssueFocusAltitude(focusCountry);
          focusOnCoordinates(
            label.lat,
            getUiBiasedLng(label.lng, targetAltitude),
            targetAltitude,
            820,
          );
        },
      })),
    [
      countries,
      focusOnCoordinates,
      getIssueFocusAltitude,
      getUiBiasedLng,
      issueLabels,
      selectedIssueId,
      setSelectedCountry,
      setSelectedIssueId,
      setSelectedSubIssueId,
    ],
  );

  const defaultCountryTopIssueLabels = useMemo(
    () =>
      labelData.map((label) => {
        const countryName = countryNameByIso.get(label.iso) ?? label.iso;
        const topIssue = countryTopIssueByIso.get(label.iso) ?? "이슈 정보 없음";
        return {
          ...label,
          issueTitle: topIssue,
          countryName,
          topIssueTitle: topIssue,
          kind: "countryTopIssue" as const,
        } satisfies LabelData;
      }),
    [countryNameByIso, countryTopIssueByIso, labelData],
  );

  const baseDisplayLabels = useMemo(() => {
    if (isLanding) return [];
    if (hideLabelsDuringTransition) return [];
    if (!isCountryIssueVisible) return defaultCountryTopIssueLabels;
    if (isKoreaSegmentationActive) return koreaPolygonLabels;
    if (isSubIssueZoomLevel && selectedIssueSubLabels.length > 0) {
      return selectedIssueSubLabels;
    }
    return globeIssueLabels;
  }, [
    defaultCountryTopIssueLabels,
    globeIssueLabels,
    hideLabelsDuringTransition,
    isCountryIssueVisible,
    isKoreaSegmentationActive,
    isLanding,
    isSubIssueZoomLevel,
    koreaPolygonLabels,
    selectedIssueSubLabels,
  ]);

  const displayLabels = useMemo(
    () =>
      baseDisplayLabels.map((label) => {
        if (!label.onClick) return label;
        return {
          ...label,
          onHoverStart: () => setLabelButtonHoverState(true),
          onHoverEnd: () => setLabelButtonHoverState(false),
        };
      }),
    [baseDisplayLabels, setLabelButtonHoverState],
  );

  return {
    issueLabels,
    displayLabels,
  };
}
