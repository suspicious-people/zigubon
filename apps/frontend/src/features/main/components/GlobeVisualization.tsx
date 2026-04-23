"use client";

import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import {
  COUNTRY_DETAIL_ZOOM_THRESHOLD,
  COUNTRY_FOCUS_ALTITUDE,
  COUNTRY_FOCUS_ALTITUDE_MAX,
  COUNTRY_FOCUS_ALTITUDE_MIN,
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
    __arc?: number[][];
  };
};

type RelatedCountryInfo = {
  iso: string;
  name: string;
  description: string;
};

type IssueRelationRule = {
  keywords: string[];
  countries: string[];
  context: string;
};

const DEFAULT_RELATED_COUNTRIES = ["USA", "CHN", "JPN", "DEU", "IND"];

const ISSUE_RELATION_RULES: IssueRelationRule[] = [
  {
    keywords: ["반도체", "chip", "semiconductor"],
    countries: ["USA", "JPN", "CHN", "DEU", "VNM"],
    context: "반도체 공급망·수요 사이클",
  },
  {
    keywords: ["수출", "물류", "공급망", "무역"],
    countries: ["CHN", "USA", "JPN", "DEU", "VNM"],
    context: "글로벌 교역·물류 흐름",
  },
  {
    keywords: ["환율", "금리", "국채", "금융"],
    countries: ["USA", "JPN", "GBR", "CHE", "CAN"],
    context: "환율·금리·자본시장",
  },
  {
    keywords: ["에너지", "전기요금", "탄소", "기후"],
    countries: ["SAU", "QAT", "ARE", "USA", "RUS"],
    context: "에너지 가격·전환 정책",
  },
  {
    keywords: ["배터리", "전동화", "자동차"],
    countries: ["CHN", "USA", "DEU", "JPN", "POL"],
    context: "배터리·전동화 산업경쟁",
  },
  {
    keywords: ["ai", "인프라", "기술", "디지털"],
    countries: ["USA", "CHN", "JPN", "IND", "SGP"],
    context: "AI·디지털 인프라 투자",
  },
  {
    keywords: ["고용", "청년", "임금"],
    countries: ["JPN", "DEU", "FRA", "USA", "CAN"],
    context: "노동시장·임금 구조",
  },
  {
    keywords: ["주택", "가계부채"],
    countries: ["USA", "CAN", "AUS", "GBR", "NLD"],
    context: "부동산·가계금융 안정성",
  },
];

const getIssueRelationContext = (issueTitle: string) => {
  const normalizedTitle = issueTitle.toLowerCase();
  const matchedRule = ISSUE_RELATION_RULES.find((rule) =>
    rule.keywords.some((keyword) =>
      normalizedTitle.includes(keyword.toLowerCase()),
    ),
  );
  return matchedRule?.context ?? "글로벌 거시·산업 연계";
};

const getRelatedCountryCandidates = (issueTitle: string) => {
  const normalizedTitle = issueTitle.toLowerCase();
  const matchedCountries = ISSUE_RELATION_RULES.flatMap((rule) =>
    rule.keywords.some((keyword) =>
      normalizedTitle.includes(keyword.toLowerCase()),
    )
      ? rule.countries
      : [],
  );

  const baseCountries =
    matchedCountries.length > 0 ? matchedCountries : DEFAULT_RELATED_COUNTRIES;
  return Array.from(new Set(baseCountries));
};

const calculateLngOffsetForRightPanel = (lat: number, altitude: number) => {
  const baseOffset = 25 * altitude;
  const latRad = (lat * Math.PI) / 180;
  const cosLat = Math.max(0.2, Math.cos(latRad));
  return baseOffset / cosLat;
};

export default function GlobeVisualization({
  isLanding = false,
}: { isLanding?: boolean } = {}) {
  const AUTO_ROTATE_BASE_ALTITUDE = 2.0;
  const AUTO_ROTATE_STOP_ALTITUDE = 0.6;
  const AUTO_ROTATE_BASE_SPEED = 0.4;
  const VISIBILITY_THRESHOLD_BUFFER = 0.01;
  const ISSUE_COLOR = "rgba(122, 190, 255, 0.56)";
  const ISSUE_ACTIVE_COLOR = "rgba(255, 242, 196, 0.9)";
  const SUB_ISSUE_COLOR = "rgba(52, 211, 235, 0.56)";
  const SUB_ISSUE_ACTIVE_COLOR = "rgba(143, 245, 255, 0.9)";
  const RELATED_COUNTRY_COLOR = "rgba(124, 217, 255, 0.58)";

  const globeEl = useRef<unknown>(null);
  const relatedCountryCodesRef = useRef<Set<string>>(new Set());
  const focusTransitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const lastLayerClickAtRef = useRef(0);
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
  const [isLoaded, setIsLoaded] = useState(false);
  const [zoomAltitude, setZoomAltitude] = useState(2.0);
  const [viewCenter, setViewCenter] = useState({ lat: 25, lng: 0 });
  const [countryQuery, setCountryQuery] = useState("");
  const [isFocusTransitioning, setIsFocusTransitioning] = useState(false);
  const [viewportSize, setViewportSize] = useState({
    width: 1920,
    height: 1080,
  });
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
  const getAutoRotateSpeedByAltitude = useCallback(
    (altitude: number) => {
      if (altitude <= AUTO_ROTATE_STOP_ALTITUDE) return 0;
      if (altitude >= AUTO_ROTATE_BASE_ALTITUDE) return AUTO_ROTATE_BASE_SPEED;
      const ratio =
        (altitude - AUTO_ROTATE_STOP_ALTITUDE) /
        (AUTO_ROTATE_BASE_ALTITUDE - AUTO_ROTATE_STOP_ALTITUDE);
      return AUTO_ROTATE_BASE_SPEED * ratio;
    },
    [
      AUTO_ROTATE_BASE_ALTITUDE,
      AUTO_ROTATE_BASE_SPEED,
      AUTO_ROTATE_STOP_ALTITUDE,
    ],
  );
  const applyAutoRotateByAltitude = useCallback(
    (altitude: number) => {
      if (isLanding || !globeEl.current) return;
      const globe = globeEl.current as GlobeController;
      if (!globe.controls) return;
      const controls = globe.controls();
      if (!controls) return;

      if (selectedSubIssueId) {
        controls.autoRotate = false;
        controls.autoRotateSpeed = 0;
        return;
      }

      const speed = getAutoRotateSpeedByAltitude(altitude);
      controls.autoRotate = speed > 0;
      controls.autoRotateSpeed = speed;
    },
    [getAutoRotateSpeedByAltitude, isLanding, selectedSubIssueId],
  );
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
        if (isLanding) {
          globe.controls().autoRotate = true;
          globe.controls().autoRotateSpeed = 2.5;
        } else {
          const initialSpeed = getAutoRotateSpeedByAltitude(2.0);
          globe.controls().autoRotate = initialSpeed > 0;
          globe.controls().autoRotateSpeed = initialSpeed;
        }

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
    const handleResize = () => {
      setViewportSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (!globeEl.current) return;
    const globe = globeEl.current as GlobeController;
    if (!globe.controls) return;
    const controls = globe.controls();
    if (!controls) return;

    if (selectedSubIssueId) {
      controls.autoRotate = false;
      controls.autoRotateSpeed = 0;
      return;
    }

    applyAutoRotateByAltitude(zoomAltitude);
  }, [applyAutoRotateByAltitude, selectedSubIssueId, zoomAltitude]);

  useEffect(() => {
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
      const isRelatedCountry = relatedCountryCodesRef.current.has(
        feature.properties.ISO_A3,
      );

      if (layer === "issue") {
        const issueId = feature.properties.__issueId;
        if (issueId && selectedIssueId === issueId) return ISSUE_ACTIVE_COLOR;
        if (isHovered) return ISSUE_ACTIVE_COLOR;
        return ISSUE_COLOR;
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
      if (isRelatedCountry) return RELATED_COUNTRY_COLOR;
      return DEFAULT_COUNTRY_COLOR;
    },
    [
      DEFAULT_COUNTRY_COLOR,
      HOVER_COUNTRY_COLOR,
      ISSUE_ACTIVE_COLOR,
      ISSUE_COLOR,
      RELATED_COUNTRY_COLOR,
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
      setViewCenter({ lat: pov.lat, lng: pov.lng });
      applyAutoRotateByAltitude(pov.altitude);
    },
    [applyAutoRotateByAltitude],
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
        applyAutoRotateByAltitude(altitude);
        focusTransitionTimerRef.current = null;
      }, duration + 120);
    },
    [applyAutoRotateByAltitude],
  );

  const isCountryDetailVisible = zoomAltitude <= COUNTRY_DETAIL_ZOOM_THRESHOLD;
  const labelCenterByIso = useMemo(() => {
    const centerMap = new Map<string, { lat: number; lng: number }>();
    for (const label of labelData) {
      centerMap.set(label.iso, { lat: label.lat, lng: label.lng });
    }
    return centerMap;
  }, [labelData]);
  const centerCountry = useMemo(() => {
    if (!countries.length) return null;
    const normalizeLngDiff = (diff: number) => {
      if (diff > 180) return diff - 360;
      if (diff < -180) return diff + 360;
      return diff;
    };

    let bestCountry: CountryFeature | null = null;
    let minDistanceScore = Number.POSITIVE_INFINITY;

    for (const country of countries) {
      const iso = country.properties.ISO_A3;
      const center = labelCenterByIso.get(iso) ?? getPolygonCenter(country);
      const latDiff = center.lat - viewCenter.lat;
      const lngDiff = normalizeLngDiff(center.lng - viewCenter.lng);
      const distanceScore = latDiff * latDiff + lngDiff * lngDiff;

      if (distanceScore < minDistanceScore) {
        minDistanceScore = distanceScore;
        bestCountry = country;
      }
    }

    return bestCountry;
  }, [countries, labelCenterByIso, viewCenter]);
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
  const selectedSubIssue = useMemo(() => {
    if (!selectedIssue || !selectedSubIssueId) return null;
    return (
      selectedIssue.subIssues.find(
        (subIssue) => subIssue.id === selectedSubIssueId,
      ) ?? null
    );
  }, [selectedIssue, selectedSubIssueId]);
  const countryNameByIso = useMemo(() => {
    const nameMap = new Map<string, string>();
    for (const country of countries) {
      nameMap.set(country.properties.ISO_A3, getLocalizedCountryName(country));
    }
    return nameMap;
  }, [countries, getLocalizedCountryName]);
  const countryTopIssueByIso = useMemo(() => {
    const topIssueMap = new Map<string, string>();
    for (const country of countries) {
      const iso = country.properties.ISO_A3;
      const countryName = countryNameByIso.get(iso) ?? country.properties.NAME;
      const countryIssueData =
        COUNTRY_ISSUES[iso] ?? buildFallbackCountryIssue(countryName, iso);
      topIssueMap.set(
        iso,
        countryIssueData.issues[0]?.title ?? "이슈 정보 없음",
      );
    }
    return topIssueMap;
  }, [countries, countryNameByIso]);
  const relatedCountries = useMemo<RelatedCountryInfo[]>(() => {
    if (
      !selectedCountry ||
      !selectedIssue ||
      !selectedIssueId ||
      selectedSubIssue
    )
      return [];
    const selectedCountryCode = selectedCountry.properties.ISO_A3;
    const selectedCountryName = getLocalizedCountryName(selectedCountry);
    const availableCountryCodes = new Set(
      countries.map((country) => country.properties.ISO_A3),
    );

    return getRelatedCountryCandidates(selectedIssue.title)
      .filter(
        (iso) => iso !== selectedCountryCode && availableCountryCodes.has(iso),
      )
      .slice(0, 4)
      .map((iso) => {
        const name = countryNameByIso.get(iso) ?? iso;
        const context = getIssueRelationContext(selectedIssue.title);
        return {
          iso,
          name,
          description: `${name}은(는) ${selectedCountryName}의 "${selectedIssue.title}" 이슈와 연결되는 ${context} 흐름에서 함께 관찰해야 할 국가입니다.`,
        };
      });
  }, [
    countries,
    countryNameByIso,
    getLocalizedCountryName,
    selectedCountry,
    selectedIssue,
    selectedSubIssue,
  ]);
  const relatedCountryCodes = useMemo(
    () => new Set(relatedCountries.map((country) => country.iso)),
    [relatedCountries],
  );
  useEffect(() => {
    relatedCountryCodesRef.current = relatedCountryCodes;
  }, [relatedCountryCodes]);
  const panelIssueSummary = useMemo(() => {
    if (!selectedIssue) return "";
    if (selectedSubIssue) {
      return `${selectedIssue.title} 이슈 안에서 "${selectedSubIssue.title}" 핵심은 ${selectedSubIssue.detail}`;
    }
    return selectedIssue.summary;
  }, [selectedIssue, selectedSubIssue]);
  const panelBackgroundKnowledge = useMemo(() => {
    if (!selectedIssue) return "";
    const context = getIssueRelationContext(selectedIssue.title);
    if (selectedSubIssue) {
      return `"${selectedSubIssue.title}"를 이해하려면 상위 이슈인 "${selectedIssue.title}"의 ${context} 구조를 먼저 봐야 합니다. 정책 변화 속도, 주요 국가 반응, 공급·수요 지표를 함께 확인하면 맥락을 빠르게 잡을 수 있습니다.`;
    }
    return `"${selectedIssue.title}"은(는) ${context} 축에서 움직이는 이슈입니다. 글로벌 정책, 주요국 시장 신호, 산업 체인 변화를 같이 봐야 변동의 원인을 정확히 해석할 수 있습니다.`;
  }, [selectedIssue, selectedSubIssue]);
  const panelPersonalizedImpact = useMemo(() => {
    if (!selectedIssue) return "";
    if (selectedSubIssue) {
      return `개인 관점에서는 "${selectedSubIssue.title}"가 소비 물가, 일자리 안정성, 투자 변동성에 직접 영향을 줄 수 있습니다. 본인의 관심 산업·자산·직무와 연결해 영향도를 우선순위로 점검하는 것이 좋습니다.`;
    }
    return `"${selectedIssue.title}"는 개인에게 생활비, 커리어 기회, 자산 가격 변동으로 체감됩니다. 사용자의 관심사(산업/투자/소비 패턴)에 맞춰 영향 경로를 분리해 보면 의사결정이 쉬워집니다.`;
  }, [selectedIssue, selectedSubIssue]);
  const koreaBaseRing = useMemo(() => {
    if (!selectedCountry || selectedCountry.properties.ISO_A3 !== "KOR")
      return [];
    return getPrimaryRing(selectedCountry);
  }, [getPrimaryRing, selectedCountry]);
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
  const getIssueFocusAltitudeByCountryAltitude = useCallback(
    (countryAltitude: number) => {
      const issueAltitude = countryAltitude * 0.62;
      return Math.max(0.1, Math.min(0.48, issueAltitude));
    },
    [],
  );
  const selectedCountryIssueZoomThreshold = useMemo(() => {
    if (!selectedCountry) return COUNTRY_FOCUS_ALTITUDE;
    return (
      getCountryFocusAltitude(selectedCountry) + VISIBILITY_THRESHOLD_BUFFER
    );
  }, [VISIBILITY_THRESHOLD_BUFFER, getCountryFocusAltitude, selectedCountry]);
  const selectedCountrySubIssueZoomThreshold = useMemo(() => {
    if (!selectedCountry) return 0.33;
    const countryAltitude = getCountryFocusAltitude(selectedCountry);
    return (
      getIssueFocusAltitudeByCountryAltitude(countryAltitude) +
      VISIBILITY_THRESHOLD_BUFFER
    );
  }, [
    VISIBILITY_THRESHOLD_BUFFER,
    getCountryFocusAltitude,
    getIssueFocusAltitudeByCountryAltitude,
    selectedCountry,
  ]);
  const centerCountryIssueZoomThreshold = useMemo(() => {
    if (!centerCountry) return COUNTRY_FOCUS_ALTITUDE;
    return getCountryFocusAltitude(centerCountry) + VISIBILITY_THRESHOLD_BUFFER;
  }, [VISIBILITY_THRESHOLD_BUFFER, centerCountry, getCountryFocusAltitude]);
  useEffect(() => {
    if (!centerCountry) return;
    if (selectedIssueId || selectedSubIssueId) return;
    if (zoomAltitude > centerCountryIssueZoomThreshold) return;

    const currentIso = selectedCountry?.properties.ISO_A3;
    const centerIso = centerCountry.properties.ISO_A3;
    if (currentIso === centerIso) return;

    setSelectedCountry(centerCountry);
    setHoverD(null);
  }, [
    centerCountry,
    centerCountryIssueZoomThreshold,
    selectedIssueId,
    selectedSubIssueId,
    selectedCountry?.properties.ISO_A3,
    zoomAltitude,
  ]);
  const isCountryIssueVisible =
    Boolean(selectedCountry) &&
    zoomAltitude <= selectedCountryIssueZoomThreshold;
  const isSubIssueZoomLevel =
    Boolean(selectedCountry) &&
    zoomAltitude <= selectedCountrySubIssueZoomThreshold;
  const isKoreaSelected = selectedCountry?.properties.ISO_A3 === "KOR";
  const isKoreaSegmentationActive =
    isKoreaSelected && isCountryIssueVisible && !selectedSubIssueId;

  const getIssueFocusAltitude = useCallback(
    (country: CountryFeature | null) => {
      if (!country) return 0.32;
      const countryAltitude = getCountryFocusAltitude(country);
      return getIssueFocusAltitudeByCountryAltitude(countryAltitude);
    },
    [getCountryFocusAltitude, getIssueFocusAltitudeByCountryAltitude],
  );

  const getSubIssueFocusAltitude = useCallback(
    (_country: CountryFeature | null) => {
      // Return a fixed altitude so the globe is visible as a large sphere on the left
      return 0.85;
    },
    [],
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
      return {
        id: issue.id,
        lat: center.lat + latOffset,
        lng: center.lng + lngOffset,
        issueTitle: issue.title,
        iso: selectedCountry.properties.ISO_A3,
        kind: "issue" as const,
        issueId: issue.id,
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
      return {
        type: "Feature",
        properties: {
          ...selectedCountry.properties,
          __layer: "issue" as const,
          __issueId: issue?.id,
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
  const koreaAllSubIssueRegions = useMemo(() => {
    if (
      !isKoreaSegmentationActive ||
      !selectedCountry ||
      !selectedCountryIssue ||
      koreaIssueRegions.length === 0
    ) {
      return [];
    }

    const center = koreaInteriorCenter ?? getPolygonCenter(selectedCountry);
    const centerCoord: number[] = [center.lng, center.lat];

    return koreaIssueRegions.flatMap((issueRegion) => {
      const issueId = issueRegion.properties.__issueId;
      const issue = selectedCountryIssue.issues.find(
        (item) => item.id === issueId,
      );
      if (!issue || issue.subIssues.length === 0) return [];

      const baseArc = issueRegion.properties.__arc;
      if (!baseArc || baseArc.length < 4) return [];

      const subArcs = splitRingIntoArcs(baseArc, issue.subIssues.length);
      return subArcs.map((arc, index) => {
        const subIssue = issue.subIssues[index];
        return {
          type: "Feature",
          properties: {
            ...issueRegion.properties,
            __layer: "subIssue" as const,
            __issueId: issue.id,
            __subIssueId: subIssue?.id,
            __arc: arc,
          },
          geometry: {
            type: "Polygon",
            coordinates: [[centerCoord, ...arc, centerCoord]],
          },
        } as RenderPolygonFeature;
      });
    });
  }, [
    isKoreaSegmentationActive,
    koreaInteriorCenter,
    koreaIssueRegions,
    selectedCountry,
    selectedCountryIssue,
    splitRingIntoArcs,
  ]);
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
          issueTitle: subIssue?.title ?? "서브이슈",
          iso: region.properties.ISO_A3,
          kind: "subIssue" as const,
          issueId,
          subIssueId: subIssueId,
          isActive: selectedSubIssueId === subIssueId,
          onClick: () => {
            if (!subIssueId || !issueId) return;
            setSelectedIssueId(issueId);
            setSelectedSubIssueId(subIssueId);
            const targetAltitude = getSubIssueFocusAltitude(selectedCountry);
            focusOnCoordinates(
              anchor.lat,
              anchor.lng -
                calculateLngOffsetForRightPanel(anchor.lat, targetAltitude),
              targetAltitude,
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
    focusOnCoordinates,
    getLabelPointAlongArc,
    getIssueFocusAltitude,
    getSubIssueFocusAltitude,
    isSubIssueZoomLevel,
    isKoreaSegmentationActive,
    koreaAllSubIssueRegions,
    koreaInteriorCenter,
    koreaIssueRegions,
    selectedCountry,
    selectedCountryIssue,
    selectedIssueId,
    selectedSubIssueId,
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
              lng - calculateLngOffsetForRightPanel(lat, targetAltitude),
              targetAltitude,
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
    isSubIssueZoomLevel,
    issueLabels,
    selectedCountry,
    selectedCountryIssue,
    selectedIssueId,
    selectedSubIssueId,
  ]);
  const defaultCountryTopIssueLabels = useMemo(
    () =>
      labelData.map((label) => {
        const countryName = countryNameByIso.get(label.iso) ?? label.iso;
        const topIssue =
          countryTopIssueByIso.get(label.iso) ?? "이슈 정보 없음";
        return {
          ...label,
          issueTitle: topIssue,
          countryName,
          topIssueTitle: topIssue,
          kind: "countryTopIssue" as const,
        };
      }),
    [countryNameByIso, countryTopIssueByIso, labelData],
  );
  const displayLabels = useMemo(() => {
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
  const renderCountryLabelElement = useCallback(
    (d: object) => buildCountryLabelElement(d as LabelData),
    [],
  );

  const focusOnCountry = useCallback(
    (country: CountryFeature) => {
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
            center.lng -
              calculateLngOffsetForRightPanel(center.lat, targetAltitude),
            targetAltitude,
            700,
          );
          return;
        }
      }

      const center = getPolygonCenter(selectedCountry);
      const targetAltitude = getSubIssueFocusAltitude(selectedCountry);
      focusOnCoordinates(
        center.lat,
        center.lng -
          calculateLngOffsetForRightPanel(center.lat, targetAltitude),
        targetAltitude,
        700,
      );
    },
    [
      focusOnCoordinates,
      getSubIssueFocusAltitude,
      isKoreaSegmentationActive,
      koreaAllSubIssueRegions,
      selectedCountry,
      selectedCountryIssue,
    ],
  );

  const handleCloseRightPanel = useCallback(() => {
    setSelectedIssueId(null);
    setSelectedSubIssueId(null);
    setHoverD(null);
    closeRightPanel();
  }, [closeRightPanel]);

  const handlePolygonClick = useCallback(
    (d: object) => {
      const feature = d as RenderPolygonFeature;
      const layer = feature.properties.__layer ?? "country";
      const now = Date.now();

      if (layer === "issue" && feature.properties.__issueId) {
        lastLayerClickAtRef.current = now;
        handleIssueSelect(feature.properties.__issueId);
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
  const hoverCountryTopIssue = useMemo(() => {
    if (!hoverD || (hoverD.properties.__layer ?? "country") !== "country") {
      return null;
    }
    return countryTopIssueByIso.get(hoverD.properties.ISO_A3) ?? null;
  }, [countryTopIssueByIso, hoverD]);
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
  const rightPanelWidthCss = "clamp(480px, 44vw, 760px)";
  const rightPanelWidthPx = Math.min(
    760,
    Math.max(480, viewportSize.width * 0.44),
  );
  const subIssueListCoreWidthPx = 300;
  const subIssueListHorizontalPaddingPx = 48; // p-6 (24px * 2)
  const subIssueListOuterWidthPx =
    subIssueListCoreWidthPx + subIssueListHorizontalPaddingPx;
  const subIssueSafeGapPx = 56;
  const shouldReserveSubIssueLane = Boolean(
    !isLanding && isIssuePanelOpen && panelSelectedSubIssueId,
  );
  const globeCanvasWidth = shouldReserveSubIssueLane
    ? Math.round(viewportSize.width * 2.2)
    : viewportSize.width;
  const listLeftBoundaryPx =
    viewportSize.width - rightPanelWidthPx - subIssueListOuterWidthPx;
  const estimatedGlobeRadiusPx = viewportSize.width * 0.45;
  const desiredCenterXMaxPx =
    listLeftBoundaryPx - subIssueSafeGapPx - estimatedGlobeRadiusPx;
  const desiredShiftPx = Math.round(
    globeCanvasWidth * 0.5 - desiredCenterXMaxPx,
  );
  const maxSafeShiftPx = Math.max(0, globeCanvasWidth - viewportSize.width - 4);
  const subIssueGlobeShiftPx = shouldReserveSubIssueLane
    ? Math.max(0, Math.min(desiredShiftPx, maxSafeShiftPx))
    : 0;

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
          {hoverLayer === "country" && hoverCountryTopIssue && (
            <div className="text-muted-foreground text-xs mt-1">
              탑1 이슈: {hoverCountryTopIssue}
            </div>
          )}
        </div>
      )}

      {/* 지구본 - 서브이슈 선택 시 왼쪽으로 이동합니다 */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <div
          className="h-full pointer-events-auto"
          style={{
            width: `${globeCanvasWidth}px`,
            transition:
              "transform 1.2s cubic-bezier(0.22, 1, 0.36, 1), width 1.2s cubic-bezier(0.22, 1, 0.36, 1)",
            transform: isLanding
              ? "translateY(45vh)"
              : shouldReserveSubIssueLane
                ? `translateX(-${subIssueGlobeShiftPx}px)`
                : "translateX(0)",
          }}
        >
          {!isLoaded && (
            <div className="text-foreground text-lg animate-pulse">
              Loading...
            </div>
          )}
          {isLoaded && (
            <Globe
              width={globeCanvasWidth}
              height={viewportSize.height}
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
      </div>

      {/* 국가 검색 사이드바 및 서브이슈 선택 목록 */}
      {!isLanding &&
        isIssuePanelOpen &&
        selectedCountry &&
        selectedCountryIssue && (
          <>
            {/* 서브이슈 플로팅 목록 */}
            {panelSelectedSubIssueId && selectedIssue && (
              <div
                className="absolute top-1/2 -translate-y-1/2 z-30 w-[300px] p-6 lg:flex flex-col gap-6 pointer-events-none"
                style={{ right: rightPanelWidthCss }}
              >
                <div className="pointer-events-auto flex flex-col gap-4">
                  {selectedIssue.subIssues.map((sub) => {
                    const isActive = sub.id === panelSelectedSubIssueId;
                    return (
                      <button
                        key={sub.id}
                        onClick={() => handleSubIssueSelect(sub.id)}
                        className={`group flex items-center gap-4 text-left transition-all ${
                          isActive ? "scale-105" : "hover:translate-x-2"
                        }`}
                      >
                        {/* 연결선 디자인 */}
                        <div
                          className={`h-px transition-all ${
                            isActive
                              ? "w-12 bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]"
                              : "w-6 bg-white/30 group-hover:bg-white/60 group-hover:w-8"
                          }`}
                        />
                        <span
                          className={`text-lg tracking-wide transition-colors ${
                            isActive
                              ? "text-cyan-200 font-bold drop-shadow-[0_0_4px_rgba(34,211,238,0.5)]"
                              : "text-white/60 group-hover:text-white"
                          }`}
                        >
                          {sub.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <CountryIssueRightPanel
              countryName={getLocalizedCountryName(selectedCountry)}
              countryCode={selectedCountry.properties.ISO_A3}
              issues={selectedCountryIssue.issues}
              selectedIssueId={panelSelectedIssueId}
              selectedSubIssueId={panelSelectedSubIssueId}
              issueSummary={panelIssueSummary}
              backgroundKnowledge={panelBackgroundKnowledge}
              personalizedImpact={panelPersonalizedImpact}
              relatedCountries={relatedCountries}
              onClose={handleCloseRightPanel}
              onSubIssueSelect={handleSubIssueSelect}
            />
          </>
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
              filteredCountries.map((country) => {
                const isSelected =
                  selectedCountry?.properties.ISO_A3 ===
                  country.properties.ISO_A3;
                const isHoveredCountry =
                  hoverD?.properties.ISO_A3 === country.properties.ISO_A3;
                const topIssue =
                  countryTopIssueByIso.get(country.properties.ISO_A3) ??
                  "이슈 정보 없음";

                return (
                  <div
                    key={country.properties.ISO_A3}
                    className={`px-3 py-2.5 rounded-lg cursor-pointer transition-all ${
                      isSelected
                        ? "bg-primary/20 text-primary font-medium"
                        : isHoveredCountry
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
                    <p className="truncate text-sm leading-tight">
                      {getLocalizedCountryName(country)}
                    </p>
                    <p
                      className={`mt-1 truncate text-[11px] leading-tight ${
                        isSelected
                          ? "text-primary/80"
                          : isHoveredCountry
                            ? "text-foreground/75"
                            : "text-muted-foreground"
                      }`}
                    >
                      탑1 이슈: {topIssue}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 확대 수치 표시 */}
      {!isLanding && (
        <div
          className={`absolute right-4 bottom-6 z-20 bg-card/80 border border-border rounded-xl px-4 py-3 backdrop-blur-md ${
            isIssuePanelOpen
              ? "lg:right-[calc(clamp(480px,44vw,760px)+220px)]"
              : "lg:right-[600px]"
          }`}
        >
          <p className="text-muted-foreground text-xs">Zoom (altitude)</p>
          <p className="text-foreground text-lg font-semibold leading-tight">
            {zoomAltitude.toFixed(2)}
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
