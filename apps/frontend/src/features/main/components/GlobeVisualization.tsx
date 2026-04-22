"use client";

import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import {
  COUNTRY_DETAIL_ZOOM_THRESHOLD,
  COUNTRY_FOCUS_ALTITUDE,
  COUNTRY_FOCUS_ALTITUDE_MAX,
  COUNTRY_FOCUS_ALTITUDE_MIN,
  COUNTRY_ISSUE_LABEL_ZOOM_THRESHOLD,
  COUNTRY_ISSUES,
  COUNTRY_NAME_KO,
  DEFAULT_COUNTRY_COLOR,
  HOVER_COUNTRY_COLOR,
  MAJOR_COUNTRIES,
  SELECTED_COUNTRY_COLOR,
} from "@/features/main/components/globe.constants";
import {
  STAR_FIELD,
  buildFallbackCountryIssue,
  createCountryLabelElement as buildCountryLabelElement,
  getCountryAreaScore,
  getPolygonCenter,
} from "@/features/main/components/globe.helpers";
import type {
  CountryFeature,
  GeoJsonData,
  GlobeController,
  LabelData,
} from "@/features/main/components/globe.types";
import CountryIssueRightPanel from "@/features/main/components/CountryIssueRightPanel";
import { useUiStore } from "@/store/ui-store";

const Globe = dynamic(() => import("react-globe.gl"), { ssr: false });

type RenderPolygonFeature = CountryFeature & {
  properties: CountryFeature["properties"] & {
    __layer?: "country" | "issue" | "subIssue";
    __issueId?: string;
    __subIssueId?: string;
    __priority?: number;
    __priorityTier?: "high" | "medium" | "low";
    __arc?: number[][];
  };
};

export default function GlobeVisualization({
  isLanding = false,
}: { isLanding?: boolean } = {}) {
  const ISSUE_HIGH_COLOR = "rgba(255, 204, 95, 0.68)";
  const ISSUE_MEDIUM_COLOR = "rgba(122, 190, 255, 0.56)";
  const ISSUE_LOW_COLOR = "rgba(97, 133, 166, 0.5)";
  const ISSUE_ACTIVE_COLOR = "rgba(255, 242, 196, 0.9)";
  const SUB_ISSUE_COLOR = "rgba(52, 211, 235, 0.56)";
  const SUB_ISSUE_ACTIVE_COLOR = "rgba(143, 245, 255, 0.9)";

  const globeEl = useRef<unknown>(null);
  const focusTransitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const [countries, setCountries] = useState<CountryFeature[]>([]);
  const [labelData, setLabelData] = useState<LabelData[]>([]);
  const [hoverD, setHoverD] = useState<RenderPolygonFeature | null>(null);
  const [selectedCountry, setSelectedCountry] = useState<CountryFeature | null>(
    null,
  );
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [selectedSubIssueId, setSelectedSubIssueId] = useState<string | null>(
    null,
  );
  const [labelMode, setLabelMode] = useState<"issue" | "subIssue">("issue");
  const [isLoaded, setIsLoaded] = useState(false);
  const [zoomAltitude, setZoomAltitude] = useState(2.0);
  const [countryQuery, setCountryQuery] = useState("");
  const [isFocusTransitioning, setIsFocusTransitioning] = useState(false);
  const rightPanel = useUiStore((state) => state.rightPanel);
  const setRightPanelCountry = useUiStore(
    (state) => state.setRightPanelCountry,
  );
  const openIssueRightPanel = useUiStore((state) => state.openIssueRightPanel);
  const openSubIssueRightPanel = useUiStore(
    (state) => state.openSubIssueRightPanel,
  );
  const closeRightPanel = useUiStore((state) => state.closeRightPanel);
  const getLocalizedCountryName = useCallback((country: CountryFeature) => {
    return (
      COUNTRY_NAME_KO[country.properties.ISO_A3] ?? country.properties.NAME
    );
  }, []);
  const getFeatureKey = useCallback((feature: RenderPolygonFeature | null) => {
    if (!feature) return null;
    const layer = feature.properties.__layer ?? "country";
    const id =
      feature.properties.__subIssueId ??
      feature.properties.__issueId ??
      feature.properties.ISO_A3;
    return `${layer}:${id}`;
  }, []);
  const getPrimaryRing = useCallback((feature: CountryFeature): number[][] => {
    const coords = feature.geometry.coordinates;
    if (feature.geometry.type === "Polygon") {
      return (coords as number[][][])[0] ?? [];
    }
    if (feature.geometry.type === "MultiPolygon") {
      const polygons = coords as number[][][][];
      let maxLen = 0;
      let biggestRing: number[][] = [];
      for (const polygon of polygons) {
        if (polygon[0] && polygon[0].length > maxLen) {
          maxLen = polygon[0].length;
          biggestRing = polygon[0];
        }
      }
      return biggestRing;
    }
    return [];
  }, []);
  const normalizeRingPoints = useCallback((ring: number[][]) => {
    if (ring.length <= 1) return ring;
    const first = ring[0];
    const last = ring[ring.length - 1];
    const isClosed = first[0] === last[0] && first[1] === last[1];
    return isClosed ? ring.slice(0, -1) : ring;
  }, []);
  const splitRingIntoArcs = useCallback(
    (ring: number[][], sliceCount: number) => {
      let points = normalizeRingPoints(ring);
      if (points.length < 3 || sliceCount <= 0) return [];

      if (points.length < sliceCount * 2) {
        const targetCount = Math.max(sliceCount * 6, points.length * 2);
        const expanded: number[][] = [];
        const n = points.length;
        for (let i = 0; i < targetCount; i += 1) {
          const scaled = (i / targetCount) * n;
          const idx = Math.floor(scaled) % n;
          const nextIdx = (idx + 1) % n;
          const ratio = scaled - Math.floor(scaled);
          const lng =
            points[idx][0] + (points[nextIdx][0] - points[idx][0]) * ratio;
          const lat =
            points[idx][1] + (points[nextIdx][1] - points[idx][1]) * ratio;
          expanded.push([lng, lat]);
        }
        points = expanded;
      }

      const arcs: number[][][] = [];
      for (let i = 0; i < sliceCount; i += 1) {
        const start = Math.floor((i * points.length) / sliceCount);
        const end =
          i === sliceCount - 1
            ? points.length - 1
            : Math.floor(((i + 1) * points.length) / sliceCount);
        const arc = points.slice(start, end + 1);
        if (arc.length >= 2) {
          arcs.push(arc);
        }
      }
      return arcs;
    },
    [normalizeRingPoints],
  );
  const isPointInRing = useCallback(
    (point: { lng: number; lat: number }, ring: number[][]) => {
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const xi = ring[i][0];
        const yi = ring[i][1];
        const xj = ring[j][0];
        const yj = ring[j][1];
        const intersects =
          yi > point.lat !== yj > point.lat &&
          point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi + 1e-12) + xi;
        if (intersects) inside = !inside;
      }
      return inside;
    },
    [],
  );
  const distancePointToSegment = useCallback(
    (p: number[], a: number[], b: number[]) => {
      const apx = p[0] - a[0];
      const apy = p[1] - a[1];
      const abx = b[0] - a[0];
      const aby = b[1] - a[1];
      const ab2 = abx * abx + aby * aby;
      if (ab2 === 0) return Math.hypot(apx, apy);
      let t = (apx * abx + apy * aby) / ab2;
      t = Math.max(0, Math.min(1, t));
      const cx = a[0] + abx * t;
      const cy = a[1] + aby * t;
      return Math.hypot(p[0] - cx, p[1] - cy);
    },
    [],
  );
  const getInteriorPointFromRing = useCallback(
    (ring: number[][]) => {
      const points = normalizeRingPoints(ring);
      if (points.length < 3) return { lat: 0, lng: 0 };

      const avg = points.reduce(
        (acc, point) => ({ lng: acc.lng + point[0], lat: acc.lat + point[1] }),
        { lng: 0, lat: 0 },
      );
      const centroid = {
        lng: avg.lng / points.length,
        lat: avg.lat / points.length,
      };
      if (isPointInRing(centroid, points)) {
        return centroid;
      }

      let minLng = Infinity;
      let maxLng = -Infinity;
      let minLat = Infinity;
      let maxLat = -Infinity;
      for (const [lng, lat] of points) {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }

      let bestPoint = centroid;
      let bestScore = -Infinity;
      const steps = 36;
      for (let y = 1; y < steps; y += 1) {
        for (let x = 1; x < steps; x += 1) {
          const lng = minLng + ((maxLng - minLng) * x) / steps;
          const lat = minLat + ((maxLat - minLat) * y) / steps;
          const candidate = { lng, lat };
          if (!isPointInRing(candidate, points)) continue;

          let minDistance = Infinity;
          for (let i = 0; i < points.length; i += 1) {
            const a = points[i];
            const b = points[(i + 1) % points.length];
            const dist = distancePointToSegment([lng, lat], a, b);
            if (dist < minDistance) minDistance = dist;
          }
          if (minDistance > bestScore) {
            bestScore = minDistance;
            bestPoint = candidate;
          }
        }
      }
      return bestPoint;
    },
    [distancePointToSegment, isPointInRing, normalizeRingPoints],
  );
  const getArcMidpoint = useCallback((arc: number[][]) => {
    if (!arc || arc.length === 0) return null;
    const midIndex = Math.floor(arc.length / 2);
    const point = arc[midIndex];
    return { lng: point[0], lat: point[1] };
  }, []);
  const getLabelPointAlongArc = useCallback(
    (center: { lng: number; lat: number }, arc: number[][], ratio: number) => {
      const midpoint = getArcMidpoint(arc);
      if (!midpoint) return center;
      return {
        lng: center.lng + (midpoint.lng - center.lng) * ratio,
        lat: center.lat + (midpoint.lat - center.lat) * ratio,
      };
    },
    [getArcMidpoint],
  );

  // GeoJSON 데이터 로드
  useEffect(() => {
    fetch(
      "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson",
    )
      .then((res) => res.json())
      .then((data: GeoJsonData) => {
        const filtered = data.features.filter((f) =>
          MAJOR_COUNTRIES.has(f.properties.ISO_A3),
        );
        setCountries(filtered);

        // 라벨 데이터 생성
        const labels = filtered.map((country) => {
          const center = getPolygonCenter(country);
          return {
            id: country.properties.ISO_A3,
            lat: center.lat,
            lng: center.lng,
            issueTitle: "",
            iso: country.properties.ISO_A3,
          };
        });
        setLabelData(labels);
        setIsLoaded(true);
      });
  }, []);

  // 지구본 초기 설정
  useEffect(() => {
    if (!isLoaded) return;

    // next/dynamic으로 인해 ref 할당이 useEffect 이후에 완료될 수 있으므로 polling 적용
    const interval = setInterval(() => {
      const globe = globeEl.current as GlobeController;
      if (globe && globe.controls && globe.controls()) {
        globe.controls().autoRotate = true;
        globe.controls().autoRotateSpeed = isLanding ? 2.5 : 0.4;

        // 랜딩 페이지일 경우 스크롤/드래그 완전히 차단 (이중 안전장치)
        globe.controls().enableZoom = !isLanding;
        if (isLanding) {
          globe.controls().enablePan = false;
          globe.controls().enableRotate = false;
        } else {
          globe.controls().enablePan = true;
          globe.controls().enableRotate = true;
        }

        const targetAltitude = isLanding ? 1.5 : 2.0;
        globe.pointOfView({ lat: 25, lng: 0, altitude: targetAltitude }, 1200);
        setZoomAltitude(targetAltitude);

        clearInterval(interval);
      }
    }, 100);

    return () => clearInterval(interval);
  }, [isLoaded, isLanding]);

  useEffect(() => {
    return () => {
      if (focusTransitionTimerRef.current) {
        clearTimeout(focusTransitionTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setLabelMode("issue");
    setSelectedIssueId(null);
    setSelectedSubIssueId(null);
    setRightPanelCountry(selectedCountry?.properties.ISO_A3 ?? null);
  }, [selectedCountry?.properties.ISO_A3, setRightPanelCountry]);

  useEffect(() => {
    if (!selectedCountry) {
      closeRightPanel();
      return;
    }
    const countryId = selectedCountry.properties.ISO_A3;
    if (selectedSubIssueId && selectedIssueId) {
      openSubIssueRightPanel({
        countryId,
        issueId: selectedIssueId,
        subIssueId: selectedSubIssueId,
      });
      return;
    }
    if (selectedIssueId) {
      openIssueRightPanel({
        countryId,
        issueId: selectedIssueId,
      });
      return;
    }
    closeRightPanel();
  }, [
    closeRightPanel,
    openIssueRightPanel,
    openSubIssueRightPanel,
    selectedCountry,
    selectedIssueId,
    selectedSubIssueId,
  ]);

  const getPolygonCapColor = useCallback(
    (d: object) => {
      const feature = d as RenderPolygonFeature;
      const layer = feature.properties.__layer ?? "country";
      const isHovered = getFeatureKey(hoverD) === getFeatureKey(feature);
      const isSelectedCountry =
        selectedCountry?.properties.ISO_A3 === feature.properties.ISO_A3;

      if (layer === "issue") {
        const issueId = feature.properties.__issueId;
        if (issueId && selectedIssueId === issueId) return ISSUE_ACTIVE_COLOR;
        if (isHovered) return ISSUE_ACTIVE_COLOR;
        const tier = feature.properties.__priorityTier ?? "low";
        if (tier === "high") return ISSUE_HIGH_COLOR;
        if (tier === "medium") return ISSUE_MEDIUM_COLOR;
        return ISSUE_LOW_COLOR;
      }

      if (layer === "subIssue") {
        const subIssueId = feature.properties.__subIssueId;
        if (subIssueId && selectedSubIssueId === subIssueId)
          return SUB_ISSUE_ACTIVE_COLOR;
        if (isHovered) return SUB_ISSUE_ACTIVE_COLOR;
        return SUB_ISSUE_COLOR;
      }

      if (isHovered) return HOVER_COUNTRY_COLOR;
      if (isSelectedCountry) return SELECTED_COUNTRY_COLOR;
      return DEFAULT_COUNTRY_COLOR;
    },
    [
      DEFAULT_COUNTRY_COLOR,
      HOVER_COUNTRY_COLOR,
      ISSUE_ACTIVE_COLOR,
      ISSUE_HIGH_COLOR,
      ISSUE_LOW_COLOR,
      ISSUE_MEDIUM_COLOR,
      SELECTED_COUNTRY_COLOR,
      SUB_ISSUE_ACTIVE_COLOR,
      SUB_ISSUE_COLOR,
      getFeatureKey,
      hoverD,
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
      return 0.006;
    },
    [
      getFeatureKey,
      hoverD,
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
    [isFocusTransitioning],
  );

  const handleZoom = useCallback(
    (pov: { lat: number; lng: number; altitude: number }) => {
      setZoomAltitude(pov.altitude);
    },
    [],
  );

  const focusOnCoordinates = useCallback(
    (lat: number, lng: number, altitude: number, duration = 900) => {
      setIsFocusTransitioning(true);

      if (!globeEl.current) {
        setIsFocusTransitioning(false);
        return;
      }

      const globe = globeEl.current as GlobeController;
      globe.controls().autoRotate = false;
      globe.pointOfView({ lat, lng, altitude }, duration);

      if (focusTransitionTimerRef.current) {
        clearTimeout(focusTransitionTimerRef.current);
      }
      focusTransitionTimerRef.current = setTimeout(() => {
        setIsFocusTransitioning(false);
        focusTransitionTimerRef.current = null;
      }, duration + 120);
    },
    [],
  );

  const isCountryDetailVisible = zoomAltitude <= COUNTRY_DETAIL_ZOOM_THRESHOLD;
  const selectedCountryIssue = useMemo(() => {
    if (!selectedCountry) return null;
    const iso = selectedCountry.properties.ISO_A3;
    const countryName = getLocalizedCountryName(selectedCountry);
    return COUNTRY_ISSUES[iso] ?? buildFallbackCountryIssue(countryName, iso);
  }, [getLocalizedCountryName, selectedCountry]);
  const selectedIssue = useMemo(() => {
    if (!selectedCountryIssue) return null;
    if (!selectedIssueId) return selectedCountryIssue.issues[0] ?? null;
    return (
      selectedCountryIssue.issues.find(
        (issue) => issue.id === selectedIssueId,
      ) ??
      selectedCountryIssue.issues[0] ??
      null
    );
  }, [selectedCountryIssue, selectedIssueId]);
  const isCountryIssueVisible =
    Boolean(selectedCountry) &&
    zoomAltitude <= COUNTRY_ISSUE_LABEL_ZOOM_THRESHOLD;
  const isKoreaSelected = selectedCountry?.properties.ISO_A3 === "KOR";
  const isKoreaSegmentationActive = isKoreaSelected && isCountryIssueVisible;
  const koreaBaseRing = useMemo(() => {
    if (!isKoreaSegmentationActive || !selectedCountry) return [];
    return getPrimaryRing(selectedCountry);
  }, [getPrimaryRing, isKoreaSegmentationActive, selectedCountry]);
  const koreaInteriorCenter = useMemo(() => {
    if (koreaBaseRing.length < 3) return null;
    return getInteriorPointFromRing(koreaBaseRing);
  }, [getInteriorPointFromRing, koreaBaseRing]);
  const countryAreaStats = useMemo(() => {
    const areaByIso = new Map<string, number>();
    const logAreas: number[] = [];

    for (const country of countries) {
      const areaScore = getCountryAreaScore(country);
      areaByIso.set(country.properties.ISO_A3, areaScore);
      logAreas.push(Math.log10(areaScore + 1));
    }

    if (logAreas.length === 0) {
      return { areaByIso, minLogArea: 0, maxLogArea: 0 };
    }

    return {
      areaByIso,
      minLogArea: Math.min(...logAreas),
      maxLogArea: Math.max(...logAreas),
    };
  }, [countries]);

  const getCountryFocusAltitude = useCallback(
    (country: CountryFeature) => {
      const areaScore =
        countryAreaStats.areaByIso.get(country.properties.ISO_A3) ?? 0;
      const scoreLog = Math.log10(areaScore + 1);
      const range = countryAreaStats.maxLogArea - countryAreaStats.minLogArea;

      if (range <= 0) return COUNTRY_FOCUS_ALTITUDE;

      const normalized = (scoreLog - countryAreaStats.minLogArea) / range;
      return (
        COUNTRY_FOCUS_ALTITUDE_MIN +
        normalized * (COUNTRY_FOCUS_ALTITUDE_MAX - COUNTRY_FOCUS_ALTITUDE_MIN)
      );
    },
    [countryAreaStats],
  );

  const getIssueFocusAltitude = useCallback(
    (country: CountryFeature | null) => {
      if (!country) return 0.32;
      const countryAltitude = getCountryFocusAltitude(country);
      const issueAltitude = countryAltitude * 0.62;
      return Math.max(0.1, Math.min(0.48, issueAltitude));
    },
    [getCountryFocusAltitude],
  );

  const getSubIssueFocusAltitude = useCallback(
    (country: CountryFeature | null) => {
      const issueAltitude = getIssueFocusAltitude(country);
      const subIssueAltitude = issueAltitude * 0.72;
      return Math.max(0.08, Math.min(0.36, subIssueAltitude));
    },
    [getIssueFocusAltitude],
  );

  const issueLabels = useMemo(() => {
    if (!isCountryIssueVisible || !selectedCountry || !selectedCountryIssue)
      return [];
    if (isKoreaSegmentationActive) return [];

    const center = getPolygonCenter(selectedCountry);
    return selectedCountryIssue.issues.slice(0, 10).map((issue, index) => {
      const angle = (Math.PI * 2 * index) / 10;
      const radius = 1.8 + (index % 2) * 1.2;
      const latOffset = Math.sin(angle) * radius;
      const lngOffset = Math.cos(angle) * radius;
      const priority = index + 1;
      return {
        id: issue.id,
        lat: center.lat + latOffset,
        lng: center.lng + lngOffset,
        issueTitle: issue.title,
        iso: selectedCountry.properties.ISO_A3,
        kind: "issue" as const,
        issueId: issue.id,
        priority,
        priorityTier: priority <= 3 ? "high" : priority <= 7 ? "medium" : "low",
      };
    });
  }, [
    isCountryIssueVisible,
    isKoreaSegmentationActive,
    selectedCountry,
    selectedCountryIssue,
  ]);
  const koreaIssueRegions = useMemo(() => {
    if (!isKoreaSegmentationActive || !selectedCountry || !selectedCountryIssue)
      return [];
    const issues = selectedCountryIssue.issues.slice(0, 10);
    const arcs = splitRingIntoArcs(koreaBaseRing, issues.length);
    const center = koreaInteriorCenter ?? getPolygonCenter(selectedCountry);
    const centerCoord: number[] = [center.lng, center.lat];

    return arcs.map((arc, index) => {
      const issue = issues[index];
      const priority = index + 1;
      return {
        type: "Feature",
        properties: {
          ...selectedCountry.properties,
          __layer: "issue" as const,
          __issueId: issue?.id,
          __priority: priority,
          __priorityTier:
            priority <= 3 ? "high" : priority <= 7 ? "medium" : "low",
          __arc: arc,
        },
        geometry: {
          type: "Polygon",
          coordinates: [[centerCoord, ...arc, centerCoord]],
        },
      } as RenderPolygonFeature;
    });
  }, [
    isKoreaSegmentationActive,
    koreaBaseRing,
    koreaInteriorCenter,
    selectedCountry,
    selectedCountryIssue,
    splitRingIntoArcs,
  ]);
  const activeIssueRegion = useMemo(() => {
    if (!selectedIssueId) return null;
    return (
      koreaIssueRegions.find(
        (feature) => feature.properties.__issueId === selectedIssueId,
      ) ?? null
    );
  }, [koreaIssueRegions, selectedIssueId]);
  const koreaSubIssueRegions = useMemo(() => {
    if (!isKoreaSegmentationActive || !activeIssueRegion || !selectedIssue)
      return [];
    const subIssues = selectedIssue.subIssues;
    if (subIssues.length === 0) return [];
    const baseArc = activeIssueRegion.properties.__arc;
    if (!baseArc || baseArc.length < 4) return [];
    const center = getPolygonCenter(activeIssueRegion);
    const centerCoord: number[] = [center.lng, center.lat];
    const arcs = splitRingIntoArcs(baseArc, subIssues.length);

    return arcs.map((arc, index) => {
      const subIssue = subIssues[index];
      return {
        type: "Feature",
        properties: {
          ...activeIssueRegion.properties,
          __layer: "subIssue" as const,
          __subIssueId: subIssue?.id,
          __arc: arc,
        },
        geometry: {
          type: "Polygon",
          coordinates: [[centerCoord, ...arc, centerCoord]],
        },
      } as RenderPolygonFeature;
    });
  }, [
    activeIssueRegion,
    isKoreaSegmentationActive,
    selectedIssue,
    splitRingIntoArcs,
  ]);
  const displayPolygons = useMemo(() => {
    const baseCountries = countries as RenderPolygonFeature[];
    if (!isKoreaSegmentationActive || !selectedCountry) return baseCountries;

    const withoutKorea = baseCountries.filter(
      (country) => country.properties.ISO_A3 !== "KOR",
    );
    if (
      labelMode === "subIssue" &&
      selectedIssueId &&
      koreaSubIssueRegions.length > 0
    ) {
      return [...withoutKorea, ...koreaSubIssueRegions];
    }
    return [...withoutKorea, ...koreaIssueRegions];
  }, [
    countries,
    isKoreaSegmentationActive,
    koreaIssueRegions,
    koreaSubIssueRegions,
    labelMode,
    selectedCountry,
    selectedIssueId,
  ]);
  const koreaPolygonLabels = useMemo(() => {
    if (!isKoreaSegmentationActive) return [];

    if (
      labelMode === "subIssue" &&
      selectedIssue &&
      koreaSubIssueRegions.length > 0
    ) {
      const issueCenter = activeIssueRegion
        ? getPolygonCenter(activeIssueRegion)
        : (koreaInteriorCenter ??
          (selectedCountry
            ? getPolygonCenter(selectedCountry)
            : { lat: 0, lng: 0 }));
      return koreaSubIssueRegions.map((region) => {
        const arc = region.properties.__arc ?? [];
        const anchor = getLabelPointAlongArc(issueCenter, arc, 0.64);
        const subIssueId = region.properties.__subIssueId;
        const subIssue = selectedIssue.subIssues.find(
          (item) => item.id === subIssueId,
        );
        return {
          id: `label-${subIssueId ?? region.properties.ISO_A3}`,
          lat: anchor.lat,
          lng: anchor.lng,
          issueTitle: subIssue?.title ?? "서브이슈",
          iso: region.properties.ISO_A3,
          kind: "subIssue" as const,
          issueId: selectedIssue.id,
          subIssueId: subIssueId,
          isActive: selectedSubIssueId === subIssueId,
          onClick: () => {
            if (!subIssueId) return;
            setSelectedSubIssueId(subIssueId);
            focusOnCoordinates(
              anchor.lat,
              anchor.lng,
              getSubIssueFocusAltitude(selectedCountry),
              700,
            );
          },
        };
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
      const priority = index + 1;
      return {
        id: `label-${issueId ?? region.properties.ISO_A3}-${priority}`,
        lat: anchor.lat,
        lng: anchor.lng,
        issueTitle: issue?.title ?? "이슈",
        iso: region.properties.ISO_A3,
        kind: "issue" as const,
        issueId,
        priority,
        priorityTier:
          priority <= 3
            ? ("high" as const)
            : priority <= 7
              ? ("medium" as const)
              : ("low" as const),
        isActive: selectedIssueId === issueId,
        onClick: () => {
          if (!issueId) return;
          setSelectedIssueId(issueId);
          setSelectedSubIssueId(null);
          setLabelMode("subIssue");
          focusOnCoordinates(
            anchor.lat,
            anchor.lng,
            getIssueFocusAltitude(selectedCountry),
            820,
          );
        },
      };
    });
  }, [
    activeIssueRegion,
    focusOnCoordinates,
    getLabelPointAlongArc,
    getIssueFocusAltitude,
    getSubIssueFocusAltitude,
    isKoreaSegmentationActive,
    koreaInteriorCenter,
    koreaIssueRegions,
    koreaSubIssueRegions,
    labelMode,
    selectedCountry,
    selectedCountryIssue,
    selectedIssue,
    selectedIssueId,
    selectedSubIssueId,
  ]);
  const selectedIssueAnchor = useMemo(() => {
    if (!issueLabels.length) return null;
    if (!selectedIssueId) return issueLabels[0];
    return (
      issueLabels.find((label) => label.issueId === selectedIssueId) ??
      issueLabels[0]
    );
  }, [issueLabels, selectedIssueId]);
  const globeLabels = useMemo(() => {
    if (!isCountryIssueVisible) return [];

    if (labelMode === "subIssue" && selectedIssue && selectedIssueAnchor) {
      return selectedIssue.subIssues.map((subIssue, index) => {
        const angle =
          (Math.PI * 2 * index) / Math.max(selectedIssue.subIssues.length, 1);
        const radius = 0.95 + (index % 2) * 0.35;
        const latOffset = Math.sin(angle) * radius;
        const lngOffset = Math.cos(angle) * radius;
        const lat = selectedIssueAnchor.lat + latOffset;
        const lng = selectedIssueAnchor.lng + lngOffset;

        return {
          id: subIssue.id,
          lat,
          lng,
          issueTitle: subIssue.title,
          iso: selectedIssueAnchor.iso,
          kind: "subIssue" as const,
          issueId: selectedIssue.id,
          subIssueId: subIssue.id,
          isActive: selectedSubIssueId === subIssue.id,
          onClick: () => {
            setSelectedSubIssueId(subIssue.id);
            focusOnCoordinates(
              lat,
              lng,
              getSubIssueFocusAltitude(selectedCountry),
              700,
            );
          },
        };
      });
    }

    return issueLabels.map((label) => ({
      ...label,
      isActive: selectedIssueId === label.issueId,
      onClick: () => {
        setSelectedIssueId(label.issueId ?? null);
        setSelectedSubIssueId(null);
        setLabelMode("subIssue");
        focusOnCoordinates(
          label.lat,
          label.lng,
          getIssueFocusAltitude(selectedCountry),
          820,
        );
      },
    }));
  }, [
    focusOnCoordinates,
    getIssueFocusAltitude,
    getSubIssueFocusAltitude,
    isCountryIssueVisible,
    issueLabels,
    labelMode,
    selectedCountry,
    selectedIssue,
    selectedIssueAnchor,
    selectedIssueId,
    selectedSubIssueId,
  ]);
  const displayLabels = useMemo(() => {
    if (isKoreaSegmentationActive) return koreaPolygonLabels;
    return globeLabels;
  }, [globeLabels, isKoreaSegmentationActive, koreaPolygonLabels]);
  const renderCountryLabelElement = useCallback(
    (d: object) => buildCountryLabelElement(d as LabelData),
    [],
  );

  const focusOnCountry = useCallback(
    (country: CountryFeature) => {
      setLabelMode("issue");
      setSelectedIssueId(null);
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
      const targetAltitude = getCountryFocusAltitude(country);
      focusOnCoordinates(
        targetCenter.lat,
        targetCenter.lng,
        targetAltitude,
        900,
      );
    },
    [
      focusOnCoordinates,
      getCountryFocusAltitude,
      getInteriorPointFromRing,
      getPrimaryRing,
      labelData,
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
      setLabelMode("subIssue");

      if (isKoreaSegmentationActive) {
        const targetRegion = koreaIssueRegions.find(
          (region) => region.properties.__issueId === issueId,
        );
        if (targetRegion) {
          const center = getPolygonCenter(targetRegion);
          focusOnCoordinates(
            center.lat,
            center.lng,
            getIssueFocusAltitude(selectedCountry),
            820,
          );
          return;
        }
      }

      const targetLabel = issueLabels.find(
        (label) => label.issueId === issueId,
      );
      if (targetLabel) {
        focusOnCoordinates(
          targetLabel.lat,
          targetLabel.lng,
          getIssueFocusAltitude(selectedCountry),
          820,
        );
        return;
      }

      const center = getPolygonCenter(selectedCountry);
      focusOnCoordinates(
        center.lat,
        center.lng,
        getIssueFocusAltitude(selectedCountry),
        820,
      );
    },
    [
      focusOnCoordinates,
      getIssueFocusAltitude,
      isKoreaSegmentationActive,
      issueLabels,
      koreaIssueRegions,
      selectedCountry,
      selectedCountryIssue,
    ],
  );

  const handleSubIssueSelect = useCallback(
    (subIssueId: string) => {
      if (!selectedCountry || !selectedIssue) return;
      const subIssueExists = selectedIssue.subIssues.some(
        (subIssue) => subIssue.id === subIssueId,
      );
      if (!subIssueExists) return;

      setSelectedSubIssueId(subIssueId);
      setLabelMode("subIssue");

      if (isKoreaSegmentationActive) {
        const targetRegion = koreaSubIssueRegions.find(
          (region) => region.properties.__subIssueId === subIssueId,
        );
        if (targetRegion) {
          const center = getPolygonCenter(targetRegion);
          focusOnCoordinates(
            center.lat,
            center.lng,
            getSubIssueFocusAltitude(selectedCountry),
            700,
          );
          return;
        }
      }

      const center = getPolygonCenter(selectedCountry);
      focusOnCoordinates(
        center.lat,
        center.lng,
        getSubIssueFocusAltitude(selectedCountry),
        700,
      );
    },
    [
      focusOnCoordinates,
      getSubIssueFocusAltitude,
      isKoreaSegmentationActive,
      koreaSubIssueRegions,
      selectedCountry,
      selectedIssue,
    ],
  );

  const handleCloseRightPanel = useCallback(() => {
    setSelectedIssueId(null);
    setSelectedSubIssueId(null);
    setLabelMode("issue");
    setHoverD(null);
    closeRightPanel();
  }, [closeRightPanel]);

  const handlePolygonClick = useCallback(
    (d: object) => {
      const feature = d as RenderPolygonFeature;
      const layer = feature.properties.__layer ?? "country";

      if (layer === "issue" && feature.properties.__issueId) {
        handleIssueSelect(feature.properties.__issueId);
        return;
      }

      if (layer === "subIssue" && feature.properties.__subIssueId) {
        handleSubIssueSelect(feature.properties.__subIssueId);
        return;
      }

      focusOnCountry(feature as CountryFeature);
    },
    [focusOnCountry, handleIssueSelect, handleSubIssueSelect],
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
  const hoverLayer = hoverD?.properties.__layer ?? "country";
  const hoverIssueTitle = useMemo(() => {
    if (!hoverD || !selectedCountryIssue) return null;
    const issueId = hoverD.properties.__issueId;
    if (!issueId) return null;
    return (
      selectedCountryIssue.issues.find((issue) => issue.id === issueId)
        ?.title ?? null
    );
  }, [hoverD, selectedCountryIssue]);
  const hoverSubIssueTitle = useMemo(() => {
    if (!hoverD || !selectedIssue) return null;
    const subIssueId = hoverD.properties.__subIssueId;
    if (!subIssueId) return null;
    return (
      selectedIssue.subIssues.find((subIssue) => subIssue.id === subIssueId)
        ?.title ?? null
    );
  }, [hoverD, selectedIssue]);
  const isIssuePanelOpen = Boolean(
    selectedCountry && selectedCountryIssue && rightPanel.open,
  );
  const panelSelectedIssueId = rightPanel.issueId ?? selectedIssueId;
  const panelSelectedSubIssueId = rightPanel.subIssueId ?? selectedSubIssueId;

  return (
    <div
      className={`relative w-full ${isLanding ? "h-full bg-transparent" : "h-screen bg-background"} overflow-hidden`}
    >
      {/* 배경 */}
      {!isLanding && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(ellipse at center, #1a2535 0%, #0a0f18 100%)",
          }}
        />
      )}

      {/* 별 효과 */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {STAR_FIELD.map((star, i) => (
          <div
            key={i}
            className="absolute bg-white rounded-full"
            style={{
              left: star.left,
              top: star.top,
              opacity: star.opacity,
              width: `${star.size}px`,
              height: `${star.size}px`,
              boxShadow:
                star.size > 1
                  ? `0 0 ${star.size * 2}px ${star.size}px rgba(255, 255, 255, 0.4)`
                  : "none",
            }}
          />
        ))}
      </div>

      {/* 호버된 국가 정보 */}
      {!isLanding && hoverD && (
        <div className="absolute top-24 lg:top-28 left-6 lg:left-10 z-10 bg-card/90 backdrop-blur-sm border border-border rounded-xl p-4 shadow-2xl">
          <div className="text-primary font-bold text-xl">
            {hoverLayer === "issue"
              ? `이슈: ${hoverIssueTitle ?? hoverD.properties.__issueId ?? ""}`
              : hoverLayer === "subIssue"
                ? `서브이슈: ${hoverSubIssueTitle ?? hoverD.properties.__subIssueId ?? ""}`
                : getLocalizedCountryName(hoverD)}
          </div>
          <div className="text-muted-foreground text-sm mt-1">
            {hoverLayer === "country"
              ? `ISO: ${hoverD.properties.ISO_A3}`
              : "클릭 시 확대/분할 전환"}
          </div>
        </div>
      )}

      {/* 지구본 - 랜딩일 때는 스무스하게 45vh 아래로 이동합니다 */}
      <div
        className={`absolute inset-0 z-0 flex items-center justify-center transition-transform duration-[1500ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isLanding ? "translate-y-[45vh]" : "translate-y-0"
        }`}
      >
        {!isLoaded && (
          <div className="text-foreground text-lg animate-pulse">
            Loading...
          </div>
        )}
        {isLoaded && (
          <Globe
            ref={(node) => {
              globeEl.current = node as GlobeController | null;
            }}
            globeImageUrl="//unpkg.com/three-globe/example/img/earth-blue-marble.jpg"
            bumpImageUrl="//unpkg.com/three-globe/example/img/earth-topology.png"
            backgroundImageUrl={
              isLanding
                ? undefined
                : "//unpkg.com/three-globe/example/img/night-sky.png"
            }
            backgroundColor="rgba(0,0,0,0)"
            // 국가 폴리곤
            polygonsData={displayPolygons}
            polygonGeoJsonGeometry={(d) =>
              (d as CountryFeature).geometry as unknown as object
            }
            polygonCapColor={getPolygonCapColor}
            polygonSideColor={() => "rgba(60, 100, 140, 0.3)"}
            polygonStrokeColor={() =>
              isCountryDetailVisible ? "#7eb8e8" : null
            }
            polygonAltitude={getPolygonAltitude}
            onPolygonHover={handlePolygonHover}
            onPolygonClick={handlePolygonClick}
            onZoom={handleZoom}
            polygonsTransitionDuration={200}
            // 국가 이슈 라벨 (가까워졌을 때 선택 국가의 이슈 10개 표시)
            htmlElementsData={displayLabels}
            htmlLat={(d) => (d as LabelData).lat}
            htmlLng={(d) => (d as LabelData).lng}
            htmlAltitude={() => 0.02}
            htmlElement={renderCountryLabelElement}
            // 대기 효과
            atmosphereColor="#6fa8dc"
            atmosphereAltitude={0.2}
          />
        )}
      </div>

      {/* 국가 검색 사이드바 */}
      {!isLanding &&
        isIssuePanelOpen &&
        selectedCountry &&
        selectedCountryIssue && (
          <CountryIssueRightPanel
            countryName={getLocalizedCountryName(selectedCountry)}
            countryCode={selectedCountry.properties.ISO_A3}
            countryOverview={selectedCountryIssue.countryOverview}
            issues={selectedCountryIssue.issues}
            selectedIssueId={panelSelectedIssueId}
            selectedSubIssueId={panelSelectedSubIssueId}
            onIssueSelect={handleIssueSelect}
            onSubIssueSelect={handleSubIssueSelect}
            onClose={handleCloseRightPanel}
          />
        )}

      {/* 국가 검색 사이드바 */}
      {!isLanding && !isIssuePanelOpen && (
        <div className="absolute right-0 top-[73px] bottom-0 z-40 w-56 bg-card/70 backdrop-blur-md border-l border-border overflow-hidden hidden lg:flex lg:flex-col">
          <div className="p-4 border-b border-border">
            <h2 className="text-foreground font-semibold">Countries</h2>
            <p className="text-muted-foreground text-xs mt-1">
              {filteredCountries.length} / {countries.length} nations
            </p>
          </div>
          <div className="px-3 py-3 border-b border-border">
            <input
              type="text"
              value={countryQuery}
              onChange={(e) => setCountryQuery(e.target.value)}
              placeholder="Search country / ISO"
              className="w-full rounded-md border border-border bg-background/80 px-2 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>
          <div className="overflow-y-auto flex-1 p-2">
            {filteredCountries.length === 0 ? (
              <div className="px-3 py-4 text-xs text-muted-foreground">
                검색 결과가 없습니다.
              </div>
            ) : (
              filteredCountries.map((country) => (
                <div
                  key={country.properties.ISO_A3}
                  className={`px-3 py-2 text-sm rounded-lg cursor-pointer transition-all ${
                    selectedCountry?.properties.ISO_A3 ===
                    country.properties.ISO_A3
                      ? "bg-primary/20 text-primary font-medium"
                      : hoverD?.properties.ISO_A3 === country.properties.ISO_A3
                        ? "bg-secondary/70 text-foreground"
                        : "text-foreground/70 hover:bg-secondary hover:text-foreground"
                  }`}
                  onMouseEnter={() => {
                    if (isFocusTransitioning) return;
                    setHoverD(country);
                  }}
                  onMouseLeave={() => {
                    if (isFocusTransitioning) return;
                    setHoverD(null);
                  }}
                  onClick={() => focusOnCountry(country)}
                >
                  {getLocalizedCountryName(country)}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 확대 수치 표시 */}
      {!isLanding && (
        <div className="absolute right-4 lg:right-[600px] bottom-6 z-20 bg-card/80 border border-border rounded-xl px-4 py-3 backdrop-blur-md">
          <p className="text-muted-foreground text-xs">Zoom (altitude)</p>
          <p className="text-foreground text-lg font-semibold leading-tight">
            {zoomAltitude.toFixed(2)}
          </p>
          <p className="text-[11px] mt-1 text-muted-foreground">
            {!isCountryIssueVisible
              ? "선택 국가에 가까워지면 이슈 10개 표시"
              : isKoreaSegmentationActive
                ? labelMode === "subIssue"
                  ? "한국: 서브이슈 폴리곤 분할 표시 중"
                  : "한국: 이슈 폴리곤 분할 표시 중"
                : labelMode === "subIssue"
                  ? "이슈 클릭됨: 서브이슈 표시 중"
                  : "이슈 클릭 시 서브이슈로 전환"}
          </p>
          <p className="text-[11px] mt-1 text-muted-foreground">
            이슈 우선순위: 1~3(높음) · 4~7(중간) · 8~10(낮음)
          </p>
        </div>
      )}

      {/* 하단 안내 */}
      {!isLanding && (
        <div className="absolute bottom-6 left-6 lg:left-10 z-10">
          <p className="text-muted-foreground text-xs lg:text-sm">
            드래그하여 회전 | 스크롤로 확대/축소 | 한국은 이슈 폴리곤 클릭 시
            서브이슈로 재분할
          </p>
        </div>
      )}
    </div>
  );
}
