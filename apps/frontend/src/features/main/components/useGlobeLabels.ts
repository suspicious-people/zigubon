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
  isKoreaSegmentationActive: boolean;
  visibleCountries: CountryFeature[];
  countries: CountryFeature[];
  labelData: LabelData[];
  labelCenterByIso: Map<string, { lat: number; lng: number }>;
  selectedCountry: CountryFeature | null;
  selectedCountryIssue: CountryIssueData | null;
  selectedIssueId: string | null;
  selectedSubIssueId: string | null;
  countryIssueByIso: Map<string, CountryIssueData>;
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
};

export function useGlobeLabels({
  isLanding,
  isCountryIssueVisible,
  isSubIssueZoomLevel,
  isKoreaSegmentationActive,
  visibleCountries,
  countries,
  labelData,
  labelCenterByIso,
  selectedCountry,
  selectedCountryIssue,
  selectedIssueId,
  selectedSubIssueId,
  countryIssueByIso,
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
}: UseGlobeLabelsParams) {
  const issueLabels = useMemo(() => {
    if (!isCountryIssueVisible || visibleCountries.length === 0) return [];
    if (isKoreaSegmentationActive) return [];

    const maxIssuesPerCountry =
      visibleCountries.length <= 2
        ? 6
        : visibleCountries.length <= 5
          ? 4
          : 2;

    return visibleCountries.flatMap((country, countryIndex) => {
      const iso = country.properties.ISO_A3;
      const countryIssueData = countryIssueByIso.get(iso);
      if (!countryIssueData) return [];

      const center = labelCenterByIso.get(iso) ?? getPolygonCenter(country);
      const issues = countryIssueData.issues.slice(0, maxIssuesPerCountry);
      const issueCount = Math.max(issues.length, 1);
      const angleOffset = ((countryIndex % 6) * Math.PI) / 10;

      return issues.map((issue, index) => {
        const angle = (Math.PI * 2 * index) / issueCount + angleOffset;
        const radius = 1.35 + (index % 2) * 0.85;
        const latOffset = Math.sin(angle) * radius;
        const lngOffset = Math.cos(angle) * radius;
        return {
          id: `${iso}-${issue.id}`,
          lat: center.lat + latOffset,
          lng: center.lng + lngOffset,
          issueTitle: `${iso} · ${issue.title}`,
          iso,
          kind: "issue" as const,
          issueId: issue.id,
        } satisfies LabelData;
      });
    });
  }, [
    countryIssueByIso,
    isCountryIssueVisible,
    isKoreaSegmentationActive,
    labelCenterByIso,
    visibleCountries,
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
          issueTitle: subIssue?.title ?? "서브이슈",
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

  const globeLabels = useMemo(() => {
    if (!isCountryIssueVisible) return [];

    if (isSubIssueZoomLevel && selectedCountry && selectedCountryIssue) {
      const allSubIssues = selectedCountryIssue.issues.flatMap((issue) =>
        issue.subIssues.map((subIssue) => ({ issue, subIssue })),
      );
      const totalCount = allSubIssues.length;
      if (totalCount === 0) return [];

      const center = getPolygonCenter(selectedCountry);
      return allSubIssues.map(({ issue, subIssue }, index) => {
        const angle = (Math.PI * 2 * index) / Math.max(totalCount, 1);
        const radius = 2.3 + (index % 3) * 0.55;
        const latOffset = Math.sin(angle) * radius;
        const lngOffset = Math.cos(angle) * radius;
        const lat = center.lat + latOffset;
        const lng = center.lng + lngOffset;

        return {
          id: subIssue.id,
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
    }

    return issueLabels.map((label) => ({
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
    }));
  }, [
    countries,
    focusOnCoordinates,
    getIssueFocusAltitude,
    getSubIssueBiasedLng,
    getSubIssueFocusAltitude,
    getUiBiasedLng,
    isCountryIssueVisible,
    isSubIssueZoomLevel,
    issueLabels,
    selectedCountry,
    selectedCountryIssue,
    selectedIssueId,
    selectedSubIssueId,
    setSelectedCountry,
    setSelectedIssueId,
    setSelectedSubIssueId,
  ]);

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
    if (!isCountryIssueVisible) return defaultCountryTopIssueLabels;
    if (isKoreaSegmentationActive) return koreaPolygonLabels;
    return globeLabels;
  }, [
    defaultCountryTopIssueLabels,
    globeLabels,
    isCountryIssueVisible,
    isKoreaSegmentationActive,
    isLanding,
    koreaPolygonLabels,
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
