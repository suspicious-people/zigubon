"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import type {
  CountryFeature,
  CountryOutlinePath,
} from "@/features/main/components/globe/lib/globe.types";
import type { RenderPolygonFeature } from "@/features/main/components/globe/lib/globeVisualization.shared";

type GlobePolygonColors = {
  issueColor: string;
  issueActiveColor: string;
  subIssueColor: string;
  subIssueActiveColor: string;
};

type UseGlobePolygonsParams = {
  colors: GlobePolygonColors;
  countries: CountryFeature[];
  isCountryInteractionDisabled: boolean;
  countryOutlineModeAltitude: number;
  zoomAltitude: number;
  isKoreaSegmentationActive: boolean;
  isSubIssueZoomLevel: boolean;
  selectedCountry: CountryFeature | null;
  focusedRelatedCountryIso: string | null;
  koreaIssueRegions: RenderPolygonFeature[];
  koreaAllSubIssueRegions: RenderPolygonFeature[];
  hoverD: RenderPolygonFeature | null;
  selectedIssueId: string | null;
  selectedSubIssueId: string | null;
  isFocusTransitioning: boolean;
  isLabelButtonHoveringRef: MutableRefObject<boolean>;
  setHoverD: Dispatch<SetStateAction<RenderPolygonFeature | null>>;
  getFeatureKey: (feature: RenderPolygonFeature | null) => string | null;
  relatedCountryCodesRef: MutableRefObject<Set<string>>;
};

const getRingArea = (ring: number[][]) => {
  if (ring.length < 3) return 0;
  let area = 0;
  for (let index = 0; index < ring.length; index += 1) {
    const current = ring[index];
    const next = ring[(index + 1) % ring.length];
    area += current[0] * next[1] - next[0] * current[1];
  }
  return Math.abs(area * 0.5);
};

const getCountryOutlineRings = (country: CountryFeature) => {
  const coordinates = country.geometry.coordinates;
  const rings =
    country.geometry.type === "Polygon"
      ? [(coordinates as number[][][])[0]]
      : (coordinates as number[][][][]).map((polygon) => polygon[0]);

  return rings
    .filter((ring): ring is number[][] => Boolean(ring && ring.length >= 4))
    .sort((a, b) => getRingArea(b) - getRingArea(a))
    .slice(0, 8);
};

const getCountryOutlinePaths = (
  country: CountryFeature | null,
  kind: CountryOutlinePath["kind"],
) => {
  if (!country) return [];
  return getCountryOutlineRings(country).map((ring, index) => ({
    id: `${kind}-${country.properties.ISO_A3}-${index}`,
    kind,
    points: ring.map(([lng, lat]) => [lat, lng] as [number, number]),
  }));
};

export function useGlobePolygons({
  colors,
  countries,
  isCountryInteractionDisabled,
  countryOutlineModeAltitude,
  zoomAltitude,
  isKoreaSegmentationActive,
  isSubIssueZoomLevel,
  selectedCountry,
  focusedRelatedCountryIso,
  koreaIssueRegions,
  koreaAllSubIssueRegions,
  hoverD,
  selectedIssueId,
  selectedSubIssueId,
  isFocusTransitioning,
  isLabelButtonHoveringRef,
  setHoverD,
  getFeatureKey,
  relatedCountryCodesRef,
}: UseGlobePolygonsParams) {
  const isCountryOutlineMode =
    Boolean(selectedIssueId || selectedSubIssueId) &&
    zoomAltitude < countryOutlineModeAltitude;
  const countryVisuals = useMemo(
    () => ({
      defaultFill: "rgba(0, 0, 0, 0)",
      defaultStroke: "rgba(116, 180, 235, 0.11)",
      defaultSide: "rgba(0, 0, 0, 0)",
      hoverFill: "rgba(83, 232, 255, 0.11)",
      hoverStroke: "rgba(224, 255, 255, 0.95)",
      hoverSide: "rgba(47, 226, 255, 0.09)",
      selectedFill: "rgba(84, 204, 255, 0.1)",
      selectedStroke: "rgba(161, 232, 255, 0.74)",
      selectedSide: "rgba(65, 209, 255, 0.08)",
      relatedFill: "rgba(0, 0, 0, 0)",
      relatedStroke: "rgba(116, 180, 235, 0.13)",
      relatedSide: "rgba(0, 0, 0, 0)",
      outlineHoverStroke: "rgba(224, 255, 255, 0.9)",
      outlineSelectedStroke: "rgba(108, 226, 255, 0.92)",
    }),
    [],
  );
  const hoverIntentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const hoverClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHoverTimers = useCallback(() => {
    if (hoverIntentTimerRef.current) {
      clearTimeout(hoverIntentTimerRef.current);
      hoverIntentTimerRef.current = null;
    }
    if (hoverClearTimerRef.current) {
      clearTimeout(hoverClearTimerRef.current);
      hoverClearTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearHoverTimers, [clearHoverTimers]);

  const commitHover = useCallback(
    (feature: RenderPolygonFeature | null) => {
      setHoverD((current) =>
        getFeatureKey(current) === getFeatureKey(feature) ? current : feature,
      );
    },
    [getFeatureKey, setHoverD],
  );
  const clearCountryHover = useCallback(() => {
    setHoverD((current) =>
      (current?.properties.__layer ?? "country") === "country" ? null : current,
    );
  }, [setHoverD]);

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
        !isCountryInteractionDisabled &&
        (selectedCountry?.properties.ISO_A3 === feature.properties.ISO_A3 ||
          focusedRelatedCountryIso === feature.properties.ISO_A3);
      const isCountryHovered = !isCountryInteractionDisabled && isHovered;
      const isRelatedCountry =
        !isCountryInteractionDisabled &&
        relatedCountryCodesRef.current.has(feature.properties.ISO_A3);

      if (layer === "issue") {
        const issueId = feature.properties.__issueId;
        if (issueId && selectedIssueId === issueId)
          return colors.issueActiveColor;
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

      if (isCountryOutlineMode) return countryVisuals.defaultFill;
      if (isCountryHovered) return countryVisuals.hoverFill;
      if (isSelectedCountry) return countryVisuals.selectedFill;
      if (isRelatedCountry) return countryVisuals.relatedFill;
      return countryVisuals.defaultFill;
    },
    [
      colors.issueActiveColor,
      colors.issueColor,
      colors.subIssueActiveColor,
      colors.subIssueColor,
      countryVisuals.defaultFill,
      countryVisuals.hoverFill,
      countryVisuals.relatedFill,
      countryVisuals.selectedFill,
      getFeatureKey,
      hoverD,
      focusedRelatedCountryIso,
      isCountryOutlineMode,
      isCountryInteractionDisabled,
      relatedCountryCodesRef,
      selectedCountry,
      selectedIssueId,
      selectedSubIssueId,
    ],
  );

  const getPolygonSideColor = useCallback(
    (d: object) => {
      const feature = d as RenderPolygonFeature;
      const layer = feature.properties.__layer ?? "country";
      const isHovered = getFeatureKey(hoverD) === getFeatureKey(feature);
      const isSelectedCountry =
        !isCountryInteractionDisabled &&
        (selectedCountry?.properties.ISO_A3 === feature.properties.ISO_A3 ||
          focusedRelatedCountryIso === feature.properties.ISO_A3);
      const isCountryHovered = !isCountryInteractionDisabled && isHovered;
      const isRelatedCountry =
        !isCountryInteractionDisabled &&
        relatedCountryCodesRef.current.has(feature.properties.ISO_A3);

      if (layer === "issue") return colors.issueColor;
      if (layer === "subIssue") return colors.subIssueColor;
      if (isCountryOutlineMode) return countryVisuals.defaultSide;
      if (isCountryHovered) return countryVisuals.hoverSide;
      if (isSelectedCountry) return countryVisuals.selectedSide;
      if (isRelatedCountry) return countryVisuals.relatedSide;
      return countryVisuals.defaultSide;
    },
    [
      colors.issueColor,
      colors.subIssueColor,
      countryVisuals.defaultSide,
      countryVisuals.hoverSide,
      countryVisuals.relatedSide,
      countryVisuals.selectedSide,
      getFeatureKey,
      hoverD,
      focusedRelatedCountryIso,
      isCountryOutlineMode,
      isCountryInteractionDisabled,
      relatedCountryCodesRef,
      selectedCountry,
    ],
  );

  const getPolygonStrokeColor = useCallback(
    (d: object) => {
      const feature = d as RenderPolygonFeature;
      const layer = feature.properties.__layer ?? "country";
      const isHovered = getFeatureKey(hoverD) === getFeatureKey(feature);
      const isSelectedCountry =
        !isCountryInteractionDisabled &&
        (selectedCountry?.properties.ISO_A3 === feature.properties.ISO_A3 ||
          focusedRelatedCountryIso === feature.properties.ISO_A3);
      const isCountryHovered = !isCountryInteractionDisabled && isHovered;
      const isRelatedCountry =
        !isCountryInteractionDisabled &&
        relatedCountryCodesRef.current.has(feature.properties.ISO_A3);
      const isOutlineSelectedCountry =
        isCountryOutlineMode &&
        (selectedCountry?.properties.ISO_A3 === feature.properties.ISO_A3 ||
          focusedRelatedCountryIso === feature.properties.ISO_A3);

      if (layer === "issue") {
        const issueId = feature.properties.__issueId;
        if (issueId && selectedIssueId === issueId)
          return colors.issueActiveColor;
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

      if (isCountryOutlineMode) {
        if (isCountryHovered) return countryVisuals.outlineHoverStroke;
        if (isOutlineSelectedCountry)
          return countryVisuals.outlineSelectedStroke;
        return countryVisuals.defaultStroke;
      }
      if (isCountryHovered) return countryVisuals.hoverStroke;
      if (isSelectedCountry) return countryVisuals.selectedStroke;
      if (isRelatedCountry) return countryVisuals.relatedStroke;
      return countryVisuals.defaultStroke;
    },
    [
      colors.issueActiveColor,
      colors.issueColor,
      colors.subIssueActiveColor,
      colors.subIssueColor,
      countryVisuals.defaultStroke,
      countryVisuals.hoverStroke,
      countryVisuals.outlineHoverStroke,
      countryVisuals.outlineSelectedStroke,
      countryVisuals.relatedStroke,
      countryVisuals.selectedStroke,
      getFeatureKey,
      hoverD,
      focusedRelatedCountryIso,
      isCountryOutlineMode,
      isCountryInteractionDisabled,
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
        !isCountryInteractionDisabled &&
        (selectedCountry?.properties.ISO_A3 === feature.properties.ISO_A3 ||
          focusedRelatedCountryIso === feature.properties.ISO_A3);
      const isCountryHovered = !isCountryInteractionDisabled && isHovered;
      const isRelatedCountry =
        !isCountryInteractionDisabled &&
        relatedCountryCodesRef.current.has(feature.properties.ISO_A3);
      const isOutlineSelectedCountry =
        isCountryOutlineMode &&
        (selectedCountry?.properties.ISO_A3 === feature.properties.ISO_A3 ||
          focusedRelatedCountryIso === feature.properties.ISO_A3);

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

      if (isCountryOutlineMode) {
        if (isCountryHovered || isOutlineSelectedCountry) return 0.0045;
        return 0.003;
      }
      if (isCountryHovered) return 0.014;
      if (isSelectedCountry) return 0.012;
      if (isRelatedCountry) return 0.006;
      return 0.004;
    },
    [
      getFeatureKey,
      hoverD,
      focusedRelatedCountryIso,
      isCountryOutlineMode,
      isCountryInteractionDisabled,
      relatedCountryCodesRef,
      selectedCountry,
      selectedIssueId,
      selectedSubIssueId,
    ],
  );

  const countryOutlinePaths = useMemo(() => {
    const focusedRelatedCountry = focusedRelatedCountryIso
      ? countries.find(
          (country) => country.properties.ISO_A3 === focusedRelatedCountryIso,
        ) ?? null
      : null;
    const focusedRelatedPaths = getCountryOutlinePaths(
      focusedRelatedCountry,
      "selected",
    );

    if (!isCountryOutlineMode) return focusedRelatedPaths;

    const hoverCountry =
      !isCountryInteractionDisabled &&
      hoverD &&
      (hoverD.properties.__layer ?? "country") === "country"
        ? (hoverD as CountryFeature)
        : null;
    const hoverIso = hoverCountry?.properties.ISO_A3 ?? null;
    const selectedPaths = getCountryOutlinePaths(selectedCountry, "selected");
    const hoverPaths =
      hoverIso && hoverIso !== selectedCountry?.properties.ISO_A3
        ? getCountryOutlinePaths(hoverCountry, "hovered")
        : [];
    const shouldShowFocusedRelatedPaths =
      focusedRelatedCountryIso &&
      focusedRelatedCountryIso !== selectedCountry?.properties.ISO_A3 &&
      focusedRelatedCountryIso !== hoverIso;

    return [
      ...selectedPaths,
      ...hoverPaths,
      ...(shouldShowFocusedRelatedPaths ? focusedRelatedPaths : []),
    ];
  }, [
    countries,
    focusedRelatedCountryIso,
    hoverD,
    isCountryInteractionDisabled,
    isCountryOutlineMode,
    selectedCountry,
  ]);

  const getCountryOutlinePathColor = useCallback((path: object) => {
    const outlinePath = path as CountryOutlinePath;
    if (outlinePath.kind === "relatedCountryLink") {
      if (outlinePath.tone === "opportunity") return "rgba(56, 189, 248, 0.92)";
      if (outlinePath.tone === "risk") return "rgba(251, 113, 133, 0.92)";
      if (outlinePath.tone === "mixed") return "rgba(250, 204, 21, 0.86)";
      return "rgba(203, 213, 225, 0.72)";
    }
    if (outlinePath.kind === "countryTopIssueCallout") {
      return "rgba(168, 194, 190, 0.48)";
    }
    if (outlinePath.kind === "subIssueLink") {
      return "rgba(244, 255, 242, 0.78)";
    }
    return outlinePath.kind === "hovered"
      ? "rgba(224, 255, 255, 0.98)"
      : "rgba(91, 218, 255, 0.92)";
  }, []);

  const getCountryOutlinePathStroke = useCallback((path: object) => {
    const outlinePath = path as CountryOutlinePath;
    if (outlinePath.kind === "relatedCountryLink") return 1.45;
    if (outlinePath.kind === "countryTopIssueCallout") return 0.78;
    if (outlinePath.kind === "subIssueLink") return 2.4;
    return outlinePath.kind === "hovered" ? 0.24 : 0.18;
  }, []);

  const handlePolygonHover = useCallback(
    (d: object | null) => {
      if (isFocusTransitioning) return;
      const feature = d as RenderPolygonFeature | null;
      clearHoverTimers();

      if (!feature) {
        hoverClearTimerRef.current = setTimeout(() => {
          commitHover(null);
          hoverClearTimerRef.current = null;
        }, 160);
        return;
      }

      const layer = feature.properties.__layer ?? "country";
      if (isLabelButtonHoveringRef.current && layer === "country") {
        clearCountryHover();
        return;
      }

      if (isCountryInteractionDisabled && layer === "country") {
        commitHover(null);
        return;
      }

      if (layer === "country") {
        hoverIntentTimerRef.current = setTimeout(() => {
          commitHover(feature);
          hoverIntentTimerRef.current = null;
        }, 110);
        return;
      }

      commitHover(feature);
    },
    [
      clearHoverTimers,
      clearCountryHover,
      commitHover,
      isCountryInteractionDisabled,
      isFocusTransitioning,
      isLabelButtonHoveringRef,
    ],
  );

  return {
    displayPolygons,
    getPolygonCapColor,
    getPolygonSideColor,
    getPolygonStrokeColor,
    getPolygonAltitude,
    countryOutlinePaths,
    getCountryOutlinePathColor,
    getCountryOutlinePathStroke,
    handlePolygonHover,
  };
}
