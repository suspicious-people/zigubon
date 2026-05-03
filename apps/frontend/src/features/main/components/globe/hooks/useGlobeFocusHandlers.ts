"use client";

import {
  useCallback,
  useMemo,
  type Dispatch,
  type MutableRefObject,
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
import type { RenderPolygonFeature } from "@/features/main/components/globe/lib/globeVisualization.shared";

type UseGlobeFocusHandlersParams = {
  countries: CountryFeature[];
  countryQuery: string;
  labelData: LabelData[];
  issueLabels: LabelData[];
  selectedCountry: CountryFeature | null;
  selectedCountryIssue: CountryIssueData | null;
  countryIssueByIso: Map<string, CountryIssueData>;
  isKoreaSegmentationActive: boolean;
  koreaIssueRegions: RenderPolygonFeature[];
  koreaAllSubIssueRegions: RenderPolygonFeature[];
  getLocalizedCountryName: (country: CountryFeature) => string;
  getCountryFocusAltitude: (country: CountryFeature) => number;
  countryClickFocusAltitude: number;
  countryTop10FocusAltitude: number;
  subIssueZoomThreshold: number;
  subIssueListFocusAltitude: number;
  getIssueFocusAltitude: (country: CountryFeature | null) => number;
  getSubIssueFocusAltitude: (country: CountryFeature | null) => number;
  getUiBiasedLng: (lng: number, altitude: number) => number;
  getSubIssueBiasedLng: (lat: number, lng: number, altitude: number) => number;
  getPrimaryRing: (feature: CountryFeature) => number[][];
  getInteriorPointFromRing: (ring: number[][]) => { lat: number; lng: number };
  focusOnCoordinates: (
    lat: number,
    lng: number,
    altitude: number,
    duration?: number,
  ) => void;
  closeRightPanel: () => void;
  lastLayerClickAtRef: MutableRefObject<number>;
  setHoverD: Dispatch<SetStateAction<RenderPolygonFeature | null>>;
  setSelectedCountry: Dispatch<SetStateAction<CountryFeature | null>>;
  setSelectedIssueId: Dispatch<SetStateAction<string | null>>;
  setSelectedSubIssueId: Dispatch<SetStateAction<string | null>>;
};

export function useGlobeFocusHandlers({
  countries,
  countryQuery,
  labelData,
  issueLabels,
  selectedCountry,
  selectedCountryIssue,
  countryIssueByIso,
  isKoreaSegmentationActive,
  koreaIssueRegions,
  koreaAllSubIssueRegions,
  getLocalizedCountryName,
  getCountryFocusAltitude,
  countryClickFocusAltitude,
  countryTop10FocusAltitude,
  subIssueZoomThreshold,
  subIssueListFocusAltitude,
  getIssueFocusAltitude,
  getSubIssueFocusAltitude,
  getUiBiasedLng,
  getSubIssueBiasedLng,
  getPrimaryRing,
  getInteriorPointFromRing,
  focusOnCoordinates,
  closeRightPanel,
  lastLayerClickAtRef,
  setHoverD,
  setSelectedCountry,
  setSelectedIssueId,
  setSelectedSubIssueId,
}: UseGlobeFocusHandlersParams) {
  const focusOnCountry = useCallback(
    (country: CountryFeature) => {
      const countryIssue = countryIssueByIso.get(country.properties.ISO_A3);
      const defaultIssueId = countryIssue?.issues[0]?.id ?? null;

      setSelectedIssueId(defaultIssueId);
      setSelectedSubIssueId(null);
      setSelectedCountry(country);
      setHoverD(country);
      const targetLabel = labelData.find(
        (label) => label.iso === country.properties.ISO_A3,
      );
      const targetCenter =
        country.properties.ISO_A3 === "KOR"
          ? getInteriorPointFromRing(getPrimaryRing(country))
          : (targetLabel ?? getPolygonCenter(country));
      const targetAltitude = defaultIssueId
        ? countryTop10FocusAltitude
        : countryClickFocusAltitude;
      const targetLng = getUiBiasedLng(targetCenter.lng, targetAltitude);
      focusOnCoordinates(targetCenter.lat, targetLng, targetAltitude, 900);
    },
    [
      focusOnCoordinates,
      countryClickFocusAltitude,
      countryIssueByIso,
      countryTop10FocusAltitude,
      getInteriorPointFromRing,
      getPrimaryRing,
      getUiBiasedLng,
      labelData,
      setHoverD,
      setSelectedCountry,
      setSelectedIssueId,
      setSelectedSubIssueId,
    ],
  );

  const handleIssueSelect = useCallback(
    (issueId: string) => {
      if (!selectedCountry || !selectedCountryIssue) return;
      const issueExists = selectedCountryIssue.issues.some(
        (issue) => issue.id === issueId,
      );
      if (!issueExists) return;

      setSelectedIssueId(issueId);
      setSelectedSubIssueId(null);

      if (isKoreaSegmentationActive) {
        const targetRegion = koreaIssueRegions.find(
          (region) => region.properties.__issueId === issueId,
        );
        if (targetRegion) {
          const center = getPolygonCenter(targetRegion);
          const targetAltitude = Math.max(
            getIssueFocusAltitude(selectedCountry),
            subIssueZoomThreshold + 0.02,
          );
          focusOnCoordinates(
            center.lat,
            getUiBiasedLng(center.lng, targetAltitude),
            targetAltitude,
            820,
          );
          return;
        }
      }

      const targetLabel = issueLabels.find(
        (label) => label.issueId === issueId,
      );
      if (targetLabel) {
        const targetAltitude = Math.max(
          getIssueFocusAltitude(selectedCountry),
          subIssueZoomThreshold + 0.02,
        );
        focusOnCoordinates(
          targetLabel.lat,
          getUiBiasedLng(targetLabel.lng, targetAltitude),
          targetAltitude,
          820,
        );
        return;
      }

      const center = getPolygonCenter(selectedCountry);
      const targetAltitude = Math.max(
        getIssueFocusAltitude(selectedCountry),
        subIssueZoomThreshold + 0.02,
      );
      focusOnCoordinates(
        center.lat,
        getUiBiasedLng(center.lng, targetAltitude),
        targetAltitude,
        820,
      );
    },
    [
      focusOnCoordinates,
      getIssueFocusAltitude,
      getUiBiasedLng,
      isKoreaSegmentationActive,
      issueLabels,
      koreaIssueRegions,
      selectedCountry,
      selectedCountryIssue,
      subIssueZoomThreshold,
      setSelectedIssueId,
      setSelectedSubIssueId,
    ],
  );
  const handleIssueDrillDown = useCallback(
    (issueId: string) => {
      if (!selectedCountry || !selectedCountryIssue) return;
      const targetIssue =
        selectedCountryIssue.issues.find((issue) => issue.id === issueId) ??
        null;
      if (!targetIssue) return;

      setSelectedIssueId(issueId);
      setSelectedSubIssueId(null);

      const targetAltitude = Math.max(
        0.12,
        Math.min(subIssueListFocusAltitude, subIssueZoomThreshold - 0.001),
      );

      if (isKoreaSegmentationActive) {
        const targetRegion = koreaIssueRegions.find(
          (region) => region.properties.__issueId === issueId,
        );
        if (targetRegion) {
          const center = getPolygonCenter(targetRegion);
          focusOnCoordinates(
            center.lat,
            getUiBiasedLng(center.lng, targetAltitude),
            targetAltitude,
            900,
          );
          return;
        }
      }

      const targetLabel = issueLabels.find(
        (label) => label.issueId === issueId,
      );
      if (targetLabel) {
        const countryCenter = getPolygonCenter(selectedCountry);
        const topIssues = selectedCountryIssue.issues.slice(0, 10);
        const issueOrder = Math.max(
          topIssues.findIndex((issue) => issue.id === issueId),
          0,
        );
        const focusPoint = getSubIssueClusterFocusPoint({
          anchorLat: targetLabel.lat,
          anchorLng: targetLabel.lng,
          countryCenter,
          issueOrder,
          totalIssueCount: Math.max(topIssues.length, 1),
          subIssueCount: Math.min(targetIssue.subIssues.length, 10),
        });
        focusOnCoordinates(
          focusPoint.lat,
          getUiBiasedLng(focusPoint.lng, targetAltitude),
          targetAltitude,
          900,
        );
        return;
      }

      const center = getPolygonCenter(selectedCountry);
      focusOnCoordinates(
        center.lat,
        getUiBiasedLng(center.lng, targetAltitude),
        targetAltitude,
        900,
      );
    },
    [
      focusOnCoordinates,
      getUiBiasedLng,
      isKoreaSegmentationActive,
      issueLabels,
      koreaIssueRegions,
      selectedCountry,
      selectedCountryIssue,
      setSelectedIssueId,
      setSelectedSubIssueId,
      subIssueListFocusAltitude,
      subIssueZoomThreshold,
    ],
  );

  const handleSubIssueSelect = useCallback(
    (subIssueId: string) => {
      if (!selectedCountry || !selectedCountryIssue) return;
      const ownerIssue =
        selectedCountryIssue.issues.find((issue) =>
          issue.subIssues.some((subIssue) => subIssue.id === subIssueId),
        ) ?? null;
      if (!ownerIssue) return;

      setSelectedIssueId(ownerIssue.id);
      setSelectedSubIssueId(subIssueId);

      if (isKoreaSegmentationActive) {
        const targetRegion = koreaAllSubIssueRegions.find(
          (region) => region.properties.__subIssueId === subIssueId,
        );
        if (targetRegion) {
          const center = getPolygonCenter(targetRegion);
          const targetAltitude = getSubIssueFocusAltitude(selectedCountry);
          focusOnCoordinates(
            center.lat,
            getSubIssueBiasedLng(center.lat, center.lng, targetAltitude),
            targetAltitude,
            700,
          );
          return;
        }
      }

      const countryCenter = getPolygonCenter(selectedCountry);
      const targetAltitude = getSubIssueFocusAltitude(selectedCountry);
      const targetIssueLabel = issueLabels.find(
        (label) => label.issueId === ownerIssue.id,
      );
      const topIssues = selectedCountryIssue.issues.slice(0, 10);
      const issueOrder = Math.max(
        topIssues.findIndex((issue) => issue.id === ownerIssue.id),
        0,
      );
      const rankedSubIssues = getRankedSubIssues(ownerIssue.subIssues);
      const subIssueOrder = Math.max(
        rankedSubIssues.findIndex((subIssue) => subIssue.id === subIssueId),
        0,
      );
      const anchorLat = targetIssueLabel?.lat ?? countryCenter.lat;
      const anchorLng = targetIssueLabel?.lng ?? countryCenter.lng;
      const fallbackAngleBase =
        (Math.PI * 2 * issueOrder) / Math.max(topIssues.length, 1);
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
      const { forward, side } = getSubIssueOrbitOffset(subIssueOrder);
      const targetLat = clampGlobeLat(
        anchorLat + outwardLat * forward + sideLat * side,
      );
      const targetLng = normalizeGlobeLng(
        anchorLng + outwardLng * forward + sideLng * side,
      );

      focusOnCoordinates(
        targetLat,
        getSubIssueBiasedLng(targetLat, targetLng, targetAltitude),
        targetAltitude,
        700,
      );
    },
    [
      focusOnCoordinates,
      getSubIssueBiasedLng,
      getSubIssueFocusAltitude,
      isKoreaSegmentationActive,
      issueLabels,
      koreaAllSubIssueRegions,
      selectedCountry,
      selectedCountryIssue,
      setSelectedIssueId,
      setSelectedSubIssueId,
    ],
  );

  const handleCloseRightPanel = useCallback(() => {
    setSelectedIssueId(null);
    setSelectedSubIssueId(null);
    setHoverD(null);

    if (selectedCountry) {
      const targetLabel = labelData.find(
        (label) => label.iso === selectedCountry.properties.ISO_A3,
      );
      const targetCenter =
        selectedCountry.properties.ISO_A3 === "KOR"
          ? getInteriorPointFromRing(getPrimaryRing(selectedCountry))
          : (targetLabel ?? getPolygonCenter(selectedCountry));
      const targetAltitude = getCountryFocusAltitude(selectedCountry);
      const targetLng = getUiBiasedLng(targetCenter.lng, targetAltitude);
      focusOnCoordinates(targetCenter.lat, targetLng, targetAltitude, 760);
    }

    closeRightPanel();
  }, [
    closeRightPanel,
    focusOnCoordinates,
    getCountryFocusAltitude,
    getInteriorPointFromRing,
    getPrimaryRing,
    getUiBiasedLng,
    labelData,
    selectedCountry,
    setHoverD,
    setSelectedIssueId,
    setSelectedSubIssueId,
  ]);

  const handlePolygonClick = useCallback(
    (d: object) => {
      const feature = d as RenderPolygonFeature;
      const layer = feature.properties.__layer ?? "country";
      const now = Date.now();

      if (layer === "issue" && feature.properties.__issueId) {
        lastLayerClickAtRef.current = now;
        handleIssueDrillDown(feature.properties.__issueId);
        return;
      }

      if (layer === "subIssue" && feature.properties.__subIssueId) {
        lastLayerClickAtRef.current = now;
        handleSubIssueSelect(feature.properties.__subIssueId);
        return;
      }

      if (now - lastLayerClickAtRef.current < 280) {
        return;
      }

      focusOnCountry(feature as CountryFeature);
    },
    [
      focusOnCountry,
      handleIssueDrillDown,
      handleSubIssueSelect,
      lastLayerClickAtRef,
    ],
  );

  const sortedCountries = useMemo(
    () =>
      [...countries].sort((a, b) =>
        getLocalizedCountryName(a).localeCompare(
          getLocalizedCountryName(b),
          "ko",
        ),
      ),
    [countries, getLocalizedCountryName],
  );

  const filteredCountries = useMemo(() => {
    const query = countryQuery.trim().toLowerCase();
    if (!query) return sortedCountries;
    return sortedCountries.filter(
      (country) =>
        getLocalizedCountryName(country).toLowerCase().includes(query) ||
        country.properties.NAME.toLowerCase().includes(query) ||
        country.properties.ISO_A3.toLowerCase().includes(query),
    );
  }, [countryQuery, getLocalizedCountryName, sortedCountries]);

  return {
    focusOnCountry,
    handleIssueSelect,
    handleIssueDrillDown,
    handleSubIssueSelect,
    handleCloseRightPanel,
    handlePolygonClick,
    filteredCountries,
  };
}
