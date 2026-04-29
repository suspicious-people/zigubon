"use client";

import {
  useCallback,
  useMemo,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import { getPolygonCenter } from "@/features/main/components/globe.helpers";
import type {
  CountryFeature,
  CountryIssueData,
  LabelData,
  SubIssueData,
} from "@/features/main/components/globe.types";
import type { RenderPolygonFeature } from "@/features/main/components/globeVisualization.shared";

const getRankedSubIssues = (subIssues: SubIssueData[]) =>
  subIssues
    .map((subIssue, index) => ({ subIssue, index }))
    .sort((a, b) => {
      if (
        typeof a.subIssue.relevanceRank === "number" ||
        typeof b.subIssue.relevanceRank === "number"
      ) {
        return (
          (a.subIssue.relevanceRank ?? Number.POSITIVE_INFINITY) -
            (b.subIssue.relevanceRank ?? Number.POSITIVE_INFINITY) ||
          a.index - b.index
        );
      }

      if (
        typeof a.subIssue.relevanceScore === "number" ||
        typeof b.subIssue.relevanceScore === "number"
      ) {
        return (
          (b.subIssue.relevanceScore ?? Number.NEGATIVE_INFINITY) -
            (a.subIssue.relevanceScore ?? Number.NEGATIVE_INFINITY) ||
          a.index - b.index
        );
      }

      return a.index - b.index;
    })
    .map(({ subIssue }) => subIssue);

const clampGlobeLat = (lat: number) => Math.max(-82, Math.min(82, lat));

const normalizeGlobeLng = (lng: number) => {
  if (lng > 180) return lng - 360;
  if (lng < -180) return lng + 360;
  return lng;
};

const getSubIssueOrbitOffset = (index: number) => {
  const offsets = [
    { forward: 1.35, side: -1.05 },
    { forward: 1.65, side: 1.18 },
    { forward: 2.7, side: -2.25 },
    { forward: 2.58, side: 0.08 },
    { forward: 2.86, side: 1.78 },
    { forward: 3.42, side: -0.98 },
    { forward: 4.35, side: 0.75 },
    { forward: 4.95, side: 1.55 },
    { forward: 4.45, side: -0.02 },
    { forward: 3.7, side: 3.0 },
  ];
  const fallbackForward = 1.35 + Math.floor(index / 2) * 0.72;
  const fallbackSide = index % 2 === 0 ? -1.42 : 1.42;

  return offsets[index] ?? { forward: fallbackForward, side: fallbackSide };
};

const getSubIssueClusterFocusPoint = ({
  anchorLat,
  anchorLng,
  countryCenter,
  issueOrder,
  totalIssueCount,
  subIssueCount,
}: {
  anchorLat: number;
  anchorLng: number;
  countryCenter: { lat: number; lng: number };
  issueOrder: number;
  totalIssueCount: number;
  subIssueCount: number;
}) => {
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
  const anchorWeight = 1.7;
  let latSum = anchorLat * anchorWeight;
  let lngSum = anchorLng * anchorWeight;
  let weightSum = anchorWeight;

  for (let index = 0; index < subIssueCount; index += 1) {
    const { forward, side } = getSubIssueOrbitOffset(index);
    latSum += clampGlobeLat(anchorLat + outwardLat * forward + sideLat * side);
    lngSum += normalizeGlobeLng(
      anchorLng + outwardLng * forward + sideLng * side,
    );
    weightSum += 1;
  }

  return {
    lat: clampGlobeLat(latSum / weightSum),
    lng: normalizeGlobeLng(lngSum / weightSum),
  };
};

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
      const defaultIssueId =
        countryIssueByIso.get(country.properties.ISO_A3)?.issues[0]?.id ?? null;
      setSelectedIssueId(defaultIssueId);
      setSelectedSubIssueId(null);
      setSelectedCountry(country);
      setHoverD(null);
      const targetLabel = labelData.find(
        (label) => label.iso === country.properties.ISO_A3,
      );
      const targetCenter =
        country.properties.ISO_A3 === "KOR"
          ? getInteriorPointFromRing(getPrimaryRing(country))
          : (targetLabel ?? getPolygonCenter(country));
      const targetAltitude = countryClickFocusAltitude;
      const targetLng = getUiBiasedLng(targetCenter.lng, targetAltitude);
      focusOnCoordinates(targetCenter.lat, targetLng, targetAltitude, 900);
    },
    [
      focusOnCoordinates,
      countryClickFocusAltitude,
      getInteriorPointFromRing,
      getPrimaryRing,
      getUiBiasedLng,
      labelData,
      setHoverD,
      setSelectedCountry,
      setSelectedIssueId,
      setSelectedSubIssueId,
      countryIssueByIso,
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
