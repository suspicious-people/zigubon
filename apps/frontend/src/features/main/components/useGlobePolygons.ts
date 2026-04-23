"use client";

import { useCallback, useMemo, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { CountryFeature } from "@/features/main/components/globe.types";
import type { RenderPolygonFeature } from "@/features/main/components/globeVisualization.shared";

type GlobePolygonColors = {
  defaultCountryColor: string;
  hoverCountryColor: string;
  selectedCountryColor: string;
  relatedCountryColor: string;
  issueColor: string;
  issueActiveColor: string;
  subIssueColor: string;
  subIssueActiveColor: string;
};

type UseGlobePolygonsParams = {
  colors: GlobePolygonColors;
  countries: CountryFeature[];
  isKoreaSegmentationActive: boolean;
  isSubIssueZoomLevel: boolean;
  selectedCountry: CountryFeature | null;
  koreaIssueRegions: RenderPolygonFeature[];
  koreaAllSubIssueRegions: RenderPolygonFeature[];
  hoverD: RenderPolygonFeature | null;
  selectedIssueId: string | null;
  selectedSubIssueId: string | null;
  isFocusTransitioning: boolean;
  setHoverD: Dispatch<SetStateAction<RenderPolygonFeature | null>>;
  getFeatureKey: (feature: RenderPolygonFeature | null) => string | null;
  relatedCountryCodesRef: MutableRefObject<Set<string>>;
};

export function useGlobePolygons({
  colors,
  countries,
  isKoreaSegmentationActive,
  isSubIssueZoomLevel,
  selectedCountry,
  koreaIssueRegions,
  koreaAllSubIssueRegions,
  hoverD,
  selectedIssueId,
  selectedSubIssueId,
  isFocusTransitioning,
  setHoverD,
  getFeatureKey,
  relatedCountryCodesRef,
}: UseGlobePolygonsParams) {
  const displayPolygons = useMemo(() => {
    const baseCountries = countries as RenderPolygonFeature[];
    if (!isKoreaSegmentationActive || !selectedCountry) return baseCountries;

    const withoutKorea = baseCountries.filter(
      (country) => country.properties.ISO_A3 !== "KOR",
    );
    if (isSubIssueZoomLevel && koreaAllSubIssueRegions.length > 0) {
      return [...withoutKorea, ...koreaAllSubIssueRegions];
    }
    return [...withoutKorea, ...koreaIssueRegions];
  }, [
    countries,
    isKoreaSegmentationActive,
    koreaAllSubIssueRegions,
    koreaIssueRegions,
    isSubIssueZoomLevel,
    selectedCountry,
  ]);

  const getPolygonCapColor = useCallback(
    (d: object) => {
      const feature = d as RenderPolygonFeature;
      const layer = feature.properties.__layer ?? "country";
      const isHovered = getFeatureKey(hoverD) === getFeatureKey(feature);
      const isSelectedCountry =
        selectedCountry?.properties.ISO_A3 === feature.properties.ISO_A3;
      const isRelatedCountry = relatedCountryCodesRef.current.has(
        feature.properties.ISO_A3,
      );

      if (layer === "issue") {
        const issueId = feature.properties.__issueId;
        if (issueId && selectedIssueId === issueId) return colors.issueActiveColor;
        if (isHovered) return colors.issueActiveColor;
        return colors.issueColor;
      }

      if (layer === "subIssue") {
        const subIssueId = feature.properties.__subIssueId;
        if (subIssueId && selectedSubIssueId === subIssueId) {
          return colors.subIssueActiveColor;
        }
        if (isHovered) return colors.subIssueActiveColor;
        return colors.subIssueColor;
      }

      if (isHovered) return colors.hoverCountryColor;
      if (isSelectedCountry) return colors.selectedCountryColor;
      if (isRelatedCountry) return colors.relatedCountryColor;
      return colors.defaultCountryColor;
    },
    [
      colors.defaultCountryColor,
      colors.hoverCountryColor,
      colors.issueActiveColor,
      colors.issueColor,
      colors.relatedCountryColor,
      colors.selectedCountryColor,
      colors.subIssueActiveColor,
      colors.subIssueColor,
      getFeatureKey,
      hoverD,
      relatedCountryCodesRef,
      selectedCountry,
      selectedIssueId,
      selectedSubIssueId,
    ],
  );

  const getPolygonAltitude = useCallback(
    (d: object) => {
      const feature = d as RenderPolygonFeature;
      const layer = feature.properties.__layer ?? "country";
      const isHovered = getFeatureKey(hoverD) === getFeatureKey(feature);
      const isSelectedCountry =
        selectedCountry?.properties.ISO_A3 === feature.properties.ISO_A3;
      const isRelatedCountry = relatedCountryCodesRef.current.has(
        feature.properties.ISO_A3,
      );

      if (layer === "issue") {
        const issueId = feature.properties.__issueId;
        if (issueId && selectedIssueId === issueId) return 0.06;
        if (isHovered) return 0.055;
        return 0.04;
      }

      if (layer === "subIssue") {
        const subIssueId = feature.properties.__subIssueId;
        if (subIssueId && selectedSubIssueId === subIssueId) return 0.075;
        if (isHovered) return 0.065;
        return 0.05;
      }

      if (isHovered) return 0.03;
      if (isSelectedCountry) return 0.02;
      if (isRelatedCountry) return 0.014;
      return 0.006;
    },
    [
      getFeatureKey,
      hoverD,
      relatedCountryCodesRef,
      selectedCountry,
      selectedIssueId,
      selectedSubIssueId,
    ],
  );

  const handlePolygonHover = useCallback(
    (d: object | null) => {
      if (isFocusTransitioning) return;
      setHoverD(d as RenderPolygonFeature | null);
    },
    [isFocusTransitioning, setHoverD],
  );

  return {
    displayPolygons,
    getPolygonCapColor,
    getPolygonAltitude,
    handlePolygonHover,
  };
}
