"use client";

import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import type { GlobeMethods } from "react-globe.gl";
import {
  COUNTRY_FOCUS_ALTITUDE,
  COUNTRY_NAME_KO,
} from "@/features/main/components/globe/lib/globe.constants";
import {
  createCountryLabelElement as buildCountryLabelElement,
  getPolygonCenter,
} from "@/features/main/components/globe/lib/globe.helpers";
import {
  getInteriorPointFromRing,
  getLabelPointAlongArc,
  getPrimaryRing,
} from "@/features/main/components/globe/lib/globe.geometry";
import type {
  CountryFeature,
  CountryOutlinePath,
  GeoJsonData,
  GlobeController,
  GlobePathPoint,
  LabelData,
  PlaceSearchResult,
} from "@/features/main/components/globe/lib/globe.types";
import { GlobeVisualizationView } from "@/features/main/components/globe/GlobeVisualizationView";
import {
  AUTO_ROTATE_BASE_ALTITUDE,
  AUTO_ROTATE_BASE_SPEED,
  AUTO_ROTATE_STOP_ALTITUDE,
  COUNTRY_CLICK_FOCUS_ALTITUDE,
  COUNTRY_OUTLINE_MODE_ALTITUDE,
  COUNTRY_SEARCH_FOCUS_ALTITUDE,
  COUNTRY_TOP10_FOCUS_ALTITUDE,
  ENABLE_KOREA_SEGMENTATION,
  GLOBE_ISSUE_COLORS,
  HOVER_RELEASE_HOLD_MS,
  MAIN_ISSUE_HIDE_ALTITUDE,
  SUB_ISSUE_LIST_FOCUS_ALTITUDE,
  SUB_ISSUE_SPLIT_ZOOM_EPSILON,
  SUB_ISSUE_SPLIT_ZOOM_THRESHOLD,
  SUB_ISSUE_ZOOM_THRESHOLD,
  VISIBILITY_THRESHOLD_BUFFER,
} from "@/features/main/components/globe/lib/globeVisualization.config";
import {
  MAP_RETURN_GLOBE_ALTITUDE,
  PLACE_FOCUS_GLOBE_ALTITUDE,
} from "@/features/main/components/globe/lib/globe-view.constants";
import {
  calculateLngOffsetForRightPanel,
  getRelatedCountryLinkTone,
  normalizeCountryIso2,
  normalizeLongitude,
  type RenderPolygonFeature,
} from "@/features/main/components/globe/lib/globeVisualization.shared";
import { useGlobeCountryFocusAltitude } from "@/features/main/components/globe/hooks/useGlobeCountryFocusAltitude";
import { useGlobeFocusHandlers } from "@/features/main/components/globe/hooks/useGlobeFocusHandlers";
import { useGlobeHoverContent } from "@/features/main/components/globe/hooks/useGlobeHoverContent";
import { useGlobeInteractiveLabelHover } from "@/features/main/components/globe/hooks/useGlobeInteractiveLabelHover";
import { useGlobeIssueModel } from "@/features/main/components/globe/hooks/useGlobeIssueModel";
import { useGlobeLabelPresentation } from "@/features/main/components/globe/hooks/useGlobeLabelPresentation";
import { useGlobeLayoutMetrics } from "@/features/main/components/globe/hooks/useGlobeLayoutMetrics";
import { useGlobeLabels } from "@/features/main/components/globe/hooks/useGlobeLabels";
import { useGlobePolygons } from "@/features/main/components/globe/hooks/useGlobePolygons";
import { useGlobeStagePointer } from "@/features/main/components/globe/hooks/useGlobeStagePointer";
import { useGlobeViewportSize } from "@/features/main/components/globe/hooks/useGlobeViewportSize";
import { useKoreaIssueRegions } from "@/features/main/components/globe/hooks/useKoreaIssueRegions";
import {
  LANDING_APPROACH_DURATION_MS,
  LANDING_ENTRY_STORAGE_KEY,
} from "@/features/landing/lib/landing.constants";
import { searchPlacesByText } from "@/features/main/place-search.api";
import { useUiStore, type MapViewContext } from "@/store/ui-store";

type SubIssueViewMode = "zoom" | "drilldown" | null;
type CountryTop10FocusOptions = {
  biasForRightPanel?: boolean;
};
const COUNTRY_ISSUE_RIGHT_ROTATION_BIAS = 0.42;
const SUB_ISSUE_RIGHT_ROTATION_BIAS = 1.2;
const SUB_ISSUE_RIGHT_PANEL_OPEN_ROTATION_BIAS = -0.55;
const INITIAL_GLOBE_VIEW: { lat: number; lng: number } = { lat: 35, lng: 150 };
const RELATED_COUNTRY_LINK_VIEW_MIN_ALTITUDE = 1.24;
const RELATED_COUNTRY_LINK_VIEW_MAX_ALTITUDE = 2.05;
type LandingVariant = "default" | "home";

type GlobeVisualizationProps = {
  isLanding?: boolean;
  landingVariant?: LandingVariant;
  landingApproachActive?: boolean;
  hideInterface?: boolean;
};

const LANDING_HOME_INITIAL_VIEW = { lat: 18, lng: -128, altitude: 129 };
const LANDING_HOME_READY_VIEW = { lat: 22, lng: -138, altitude: 114 };
const LANDING_HOME_APPROACH_VIEW = { lat: 36, lng: 128, altitude: 1.7 };
const LANDING_ENTRY_MAX_AGE_MS = 6000;

function getLandingEntryPending() {
  if (typeof window === "undefined") return false;

  const startedAt = Number(
    window.sessionStorage.getItem(LANDING_ENTRY_STORAGE_KEY),
  );
  return (
    Number.isFinite(startedAt) &&
    Date.now() - startedAt < LANDING_ENTRY_MAX_AGE_MS
  );
}

function getLandingViewCenter(view: { lat: number; lng: number }) {
  return {
    lat: view.lat,
    lng: normalizeLongitude(view.lng),
  };
}

function isSameMapViewContext(
  left: MapViewContext | null,
  right: MapViewContext,
) {
  return (
    left?.selectedPlace?.id === right.selectedPlace?.id &&
    Object.is(left?.center?.lat, right.center?.lat) &&
    Object.is(left?.center?.lng, right.center?.lng) &&
    left?.countryName === right.countryName
  );
}

type LandingCameraView = {
  lat: number;
  lng: number;
  altitude: number;
};

function clampProgress(progress: number) {
  return Math.min(1, Math.max(0, progress));
}

function smoothStep(progress: number) {
  const clampedProgress = clampProgress(progress);
  return clampedProgress * clampedProgress * (3 - 2 * clampedProgress);
}

function interpolateLandingView(
  fromView: LandingCameraView,
  toView: LandingCameraView,
  progress: number,
): LandingCameraView {
  const clampedProgress = clampProgress(progress);
  return {
    lat: fromView.lat + (toView.lat - fromView.lat) * clampedProgress,
    lng: fromView.lng + (toView.lng - fromView.lng) * clampedProgress,
    altitude:
      fromView.altitude +
      (toView.altitude - fromView.altitude) * clampedProgress,
  };
}

function getShortestOrbitLngDelta(startLng: number, targetLng: number) {
  const normalizedStartLng = normalizeLongitude(startLng);
  const normalizedTargetLng = normalizeLongitude(targetLng);
  let delta = normalizedTargetLng - normalizedStartLng;

  while (delta > 180) {
    delta -= 360;
  }

  while (delta < -180) {
    delta += 360;
  }

  return delta;
}

function getCartesianPoint(lat: number, lng: number) {
  const latRad = (lat * Math.PI) / 180;
  const lngRad = (lng * Math.PI) / 180;
  const cosLat = Math.cos(latRad);

  return {
    x: cosLat * Math.cos(lngRad),
    y: Math.sin(latRad),
    z: cosLat * Math.sin(lngRad),
  };
}

function getLatLngFromCartesian(point: { x: number; y: number; z: number }) {
  const length = Math.hypot(point.x, point.y, point.z);
  if (length <= 0) return INITIAL_GLOBE_VIEW;

  const x = point.x / length;
  const y = point.y / length;
  const z = point.z / length;

  return {
    lat: (Math.asin(y) * 180) / Math.PI,
    lng: normalizeLongitude((Math.atan2(z, x) * 180) / Math.PI),
  };
}

function getAngularDistanceDeg(
  pointA: { lat: number; lng: number },
  pointB: { lat: number; lng: number },
) {
  const a = getCartesianPoint(pointA.lat, pointA.lng);
  const b = getCartesianPoint(pointB.lat, pointB.lng);
  const dot = a.x * b.x + a.y * b.y + a.z * b.z;
  const clampedDot = Math.max(-1, Math.min(1, dot));

  return (Math.acos(clampedDot) * 180) / Math.PI;
}

function getGreatCirclePoint(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  progress: number,
) {
  const start = getCartesianPoint(from.lat, from.lng);
  const end = getCartesianPoint(to.lat, to.lng);
  const dot = Math.max(
    -1,
    Math.min(1, start.x * end.x + start.y * end.y + start.z * end.z),
  );
  const omega = Math.acos(dot);
  const sinOmega = Math.sin(omega);

  if (sinOmega < 0.000001) {
    return {
      lat: from.lat + (to.lat - from.lat) * progress,
      lng: normalizeLongitude(
        from.lng + getShortestOrbitLngDelta(from.lng, to.lng) * progress,
      ),
    };
  }

  const startWeight = Math.sin((1 - progress) * omega) / sinOmega;
  const endWeight = Math.sin(progress * omega) / sinOmega;

  return getLatLngFromCartesian({
    x: start.x * startWeight + end.x * endWeight,
    y: start.y * startWeight + end.y * endWeight,
    z: start.z * startWeight + end.z * endWeight,
  });
}

function getRelatedCountryLinkPathPoints(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): GlobePathPoint[] {
  const distance = getAngularDistanceDeg(from, to);
  const peakAltitude = Math.min(0.38, Math.max(0.13, distance / 360));
  const pointCount = 30;

  return Array.from({ length: pointCount + 1 }, (_, index) => {
    const progress = index / pointCount;
    const point = getGreatCirclePoint(from, to, progress);
    const altitude = 0.025 + Math.sin(Math.PI * progress) * peakAltitude;

    return [point.lat, point.lng, altitude] as GlobePathPoint;
  });
}

function getRelatedCountryLinkViewTarget(
  points: { lat: number; lng: number }[],
) {
  if (points.length === 0) {
    return { ...INITIAL_GLOBE_VIEW, altitude: 1.65 };
  }

  const vectorSum = points.reduce(
    (sum, point) => {
      const vector = getCartesianPoint(point.lat, point.lng);
      return {
        x: sum.x + vector.x,
        y: sum.y + vector.y,
        z: sum.z + vector.z,
      };
    },
    { x: 0, y: 0, z: 0 },
  );
  const center = getLatLngFromCartesian(vectorSum);
  const maxDistance = points.reduce(
    (max, point) => Math.max(max, getAngularDistanceDeg(center, point)),
    0,
  );
  const altitude = Math.min(
    RELATED_COUNTRY_LINK_VIEW_MAX_ALTITUDE,
    Math.max(RELATED_COUNTRY_LINK_VIEW_MIN_ALTITUDE, 1.08 + maxDistance / 95),
  );

  return { ...center, altitude };
}

const koreanRegionNames =
  typeof Intl !== "undefined" && "DisplayNames" in Intl
    ? new Intl.DisplayNames(["ko"], { type: "region" })
    : null;

export default function GlobeVisualization({
  isLanding = false,
  landingVariant = "default",
  landingApproachActive = false,
  hideInterface = false,
}: GlobeVisualizationProps = {}) {
  const globeEl = useRef<GlobeMethods | undefined>(undefined);
  const globeStageRef = useRef<HTMLDivElement | null>(null);
  const relatedCountryCodesRef = useRef<Set<string>>(new Set());
  const focusTransitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const subIssuePathTransitionTimerRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const landingHomeIntroTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const landingApproachAnimationFrameRef = useRef<number | null>(null);
  const modalIssueFocusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const relatedCountryPerspectiveTimerRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const isLandingApproachAnimatingRef = useRef(false);
  const lastLayerClickAtRef = useRef(0);
  const pendingLocalSubIssueSelectionRef = useRef<string | null>(null);
  const isLabelButtonHoveringRef = useRef(false);
  const suppressCenterCountryAutoSelectRef = useRef(false);
  const previousZoomAltitudeRef = useRef(2.0);
  const viewportSize = useGlobeViewportSize();
  const resolveZoomAnchorIssueIdFromPointer =
    useGlobeStagePointer(globeStageRef);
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
  const [isRelatedCountryLinkViewOpen, setIsRelatedCountryLinkViewOpen] =
    useState(false);
  const [
    requestedRelatedCountryPerspectiveIso,
    setRequestedRelatedCountryPerspectiveIso,
  ] = useState<string | null>(null);
  const [focusedRelatedCountryOutlineIso, setFocusedRelatedCountryOutlineIso] =
    useState<string | null>(null);
  const [dismissedIssuePanelCountryId, setDismissedIssuePanelCountryId] =
    useState<string | null>(null);
  const [requestedIssuePanelCountryId, setRequestedIssuePanelCountryId] =
    useState<string | null>(null);
  const [zoomAnchorIssueId, setZoomAnchorIssueId] = useState<string | null>(
    null,
  );
  const [subIssueViewMode, setSubIssueViewMode] =
    useState<SubIssueViewMode>(null);
  const [subIssuePathTransitionDuration, setSubIssuePathTransitionDuration] =
    useState(0);
  const [isLoaded, setIsLoaded] = useState(false);
  const [zoomAltitude, setZoomAltitude] = useState(2.0);
  const [viewCenter, setViewCenter] = useState(INITIAL_GLOBE_VIEW);
  const [countryQuery, setCountryQuery] = useState("");
  const [placeQuery, setPlaceQuery] = useState("");
  const [placeResults, setPlaceResults] = useState<PlaceSearchResult[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<PlaceSearchResult | null>(
    null,
  );
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [isPlaceSearching, setIsPlaceSearching] = useState(false);
  const [placeSearchError, setPlaceSearchError] = useState<string | null>(null);
  const [isFocusTransitioning, setIsFocusTransitioning] = useState(false);
  const [pendingModalIssueFocus, setPendingModalIssueFocus] = useState<{
    countryId: string;
    issueId: string;
    openSubIssueList?: boolean;
    subIssueId?: string;
    waitForCountryFocus?: boolean;
  } | null>(null);
  const rightPanel = useUiStore((state) => state.rightPanel);
  const pendingCountryFocus = useUiStore((state) => state.pendingCountryFocus);
  const pendingIssueFocus = useUiStore((state) => state.pendingIssueFocus);
  const pendingSubIssueFocus = useUiStore(
    (state) => state.pendingSubIssueFocus,
  );
  const pendingMapLocationFocus = useUiStore(
    (state) => state.pendingMapLocationFocus,
  );
  const globeResetRequestId = useUiStore((state) => state.globeResetRequestId);
  const mapDisplayMode = useUiStore((state) => state.mapDisplayMode);
  const clearPendingCountryFocus = useUiStore(
    (state) => state.clearPendingCountryFocus,
  );
  const clearPendingIssueFocus = useUiStore(
    (state) => state.clearPendingIssueFocus,
  );
  const clearPendingSubIssueFocus = useUiStore(
    (state) => state.clearPendingSubIssueFocus,
  );
  const clearPendingMapLocationFocus = useUiStore(
    (state) => state.clearPendingMapLocationFocus,
  );
  const setRightPanelCountry = useUiStore(
    (state) => state.setRightPanelCountry,
  );
  const setIssuePanelVisible = useUiStore(
    (state) => state.setIssuePanelVisible,
  );
  const setMapViewContext = useUiStore((state) => state.setMapViewContext);
  const openIssueRightPanel = useUiStore((state) => state.openIssueRightPanel);
  const openSubIssueRightPanel = useUiStore(
    (state) => state.openSubIssueRightPanel,
  );
  const closeRightPanel = useUiStore((state) => state.closeRightPanel);
  const mapViewContextRef = useRef<MapViewContext | null>(null);
  const mapViewContextTimerRef = useRef<number | null>(null);
  const previousRightPanelRef = useRef(rightPanel);
  const isDesktopViewport = viewportSize.width >= 1024;
  const isHomeLanding = isLanding && landingVariant === "home";
  const [isLandingEntryActive, setIsLandingEntryActive] = useState(() =>
    getLandingEntryPending(),
  );
  suppressCenterCountryAutoSelectRef.current =
    isFocusTransitioning ||
    requestedIssuePanelCountryId !== null ||
    rightPanel.open;
  const getLocalizedCountryName = useCallback((country: CountryFeature) => {
    const manualName = COUNTRY_NAME_KO[country.properties.ISO_A3];
    if (manualName) return manualName;

    const isoA2 = country.properties.ISO_A2;
    if (isoA2 && /^[A-Z]{2}$/.test(isoA2)) {
      try {
        const localizedName = koreanRegionNames?.of(isoA2);
        if (localizedName && localizedName !== isoA2) return localizedName;
      } catch {
        // 일부 특수 지역 코드는 Intl.DisplayNames가 지원하지 않을 수 있습니다.
      }
    }

    return `${country.properties.ISO_A3} 국가`;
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

      if (mapDisplayMode === "map") {
        controls.autoRotate = false;
        controls.autoRotateSpeed = 0;
        return;
      }

      if (isLabelButtonHoveringRef.current) {
        controls.autoRotate = false;
        controls.autoRotateSpeed = 0;
        return;
      }

      if (selectedSubIssueId) {
        controls.autoRotate = false;
        controls.autoRotateSpeed = 0;
        return;
      }

      const speed = getAutoRotateSpeedByAltitude(altitude);
      controls.autoRotate = speed > 0;
      controls.autoRotateSpeed = speed;
    },
    [
      getAutoRotateSpeedByAltitude,
      isLanding,
      mapDisplayMode,
      selectedSubIssueId,
    ],
  );
  const setLabelButtonHoverState = useCallback(
    (hovered: boolean) => {
      isLabelButtonHoveringRef.current = hovered;
      if (hovered) {
        setHoverD((current) =>
          (current?.properties.__layer ?? "country") === "country"
            ? null
            : current,
        );
      }
      if (!hovered) {
        applyAutoRotateByAltitude(zoomAltitude);
      } else if (!isLanding && globeEl.current) {
        const globe = globeEl.current as GlobeController;
        const controls = globe.controls?.();
        if (controls) {
          controls.autoRotate = false;
          controls.autoRotateSpeed = 0;
        }
      }
    },
    [applyAutoRotateByAltitude, isLanding, zoomAltitude],
  );
  const { clearInteractiveLabelHover } = useGlobeInteractiveLabelHover({
    globeStageRef,
    hoverReleaseHoldMs: HOVER_RELEASE_HOLD_MS,
  });
  // GeoJSON 데이터 로드
  useEffect(() => {
    fetch("/data/natural-earth/ne_110m_admin_0_countries.geojson")
      .then((res) => res.json())
      .then((data: GeoJsonData) => {
        const validCountries = data.features.flatMap((feature) => {
          if (feature.properties.ISO_A3 && feature.properties.ISO_A3 !== "-99") {
            return [feature];
          }

          if (feature.properties.ADM0_A3 === "NOR") {
            return [
              {
                ...feature,
                properties: {
                  ...feature.properties,
                  ISO_A2: "NO",
                  ISO_A3: "NOR",
                },
              },
            ];
          }

          return [];
        });
        setCountries(validCountries);

        // 라벨 데이터 생성
        const labels = validCountries.map((country) => {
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

    // next/dynamic으로 ref 할당이 useEffect 이후 완료될 수 있어 polling 적용
    const interval = setInterval(() => {
      const globe = globeEl.current as GlobeController;
      if (globe && globe.controls && globe.controls()) {
        const shouldUseLandingEntry = !isLanding && getLandingEntryPending();

        if (shouldUseLandingEntry && typeof window !== "undefined") {
          window.sessionStorage.removeItem(LANDING_ENTRY_STORAGE_KEY);
          setIsLandingEntryActive(true);
        }

        if (isLanding) {
          globe.controls().autoRotate = true;
          globe.controls().autoRotateSpeed = isHomeLanding ? 1.15 : 2.5;
        } else if (shouldUseLandingEntry) {
          globe.controls().autoRotate = false;
          globe.controls().autoRotateSpeed = 0;
        } else {
          const initialSpeed = getAutoRotateSpeedByAltitude(2.0);
          globe.controls().autoRotate = initialSpeed > 0;
          globe.controls().autoRotateSpeed = initialSpeed;
        }

        // 랜딩 페이지에서는 스크롤 줌과 회전을 차단
        globe.controls().enableZoom = !isLanding;
        if (isLanding) {
          globe.controls().enablePan = false;
          globe.controls().enableRotate = false;
        } else {
          globe.controls().enablePan = true;
          globe.controls().enableRotate = true;
        }

        const targetView = isHomeLanding
          ? LANDING_HOME_READY_VIEW
          : shouldUseLandingEntry
            ? LANDING_HOME_APPROACH_VIEW
            : { ...INITIAL_GLOBE_VIEW, altitude: isLanding ? 1.5 : 2.0 };

        if (isHomeLanding) {
          globe.pointOfView(LANDING_HOME_INITIAL_VIEW, 0);
          if (landingHomeIntroTimerRef.current) {
            clearTimeout(landingHomeIntroTimerRef.current);
          }
          landingHomeIntroTimerRef.current = setTimeout(() => {
            const currentGlobe = globeEl.current as GlobeController | undefined;
            currentGlobe?.pointOfView(LANDING_HOME_READY_VIEW, 1400);
            landingHomeIntroTimerRef.current = null;
          }, 120);
        } else if (shouldUseLandingEntry) {
          globe.pointOfView(LANDING_HOME_APPROACH_VIEW, 0);
          setViewCenter(getLandingViewCenter(LANDING_HOME_APPROACH_VIEW));
        } else {
          globe.pointOfView(targetView, 1200);
        }

        const targetAltitude = targetView.altitude;
        previousZoomAltitudeRef.current = targetAltitude;
        setZoomAltitude(targetAltitude);

        clearInterval(interval);
      }
    }, 100);

    return () => clearInterval(interval);
  }, [getAutoRotateSpeedByAltitude, isHomeLanding, isLanding, isLoaded]);

  useEffect(() => {
    if (!isLandingEntryActive || isLanding) return;

    const globe = globeEl.current as GlobeController | undefined;
    const controls = globe?.controls?.();
    if (controls) {
      controls.autoRotate = false;
      controls.autoRotateSpeed = 0;
    }

    const timer = setTimeout(() => {
      setIsLandingEntryActive(false);
      applyAutoRotateByAltitude(previousZoomAltitudeRef.current);
    }, 900);

    return () => clearTimeout(timer);
  }, [applyAutoRotateByAltitude, isLanding, isLandingEntryActive]);

  useEffect(() => {
    if (!isHomeLanding || !landingApproachActive || !isLoaded) return;
    const globe = globeEl.current as GlobeController | undefined;
    if (!globe?.controls) return;

    if (landingApproachAnimationFrameRef.current !== null) {
      window.cancelAnimationFrame(landingApproachAnimationFrameRef.current);
      landingApproachAnimationFrameRef.current = null;
    }
    if (landingHomeIntroTimerRef.current) {
      clearTimeout(landingHomeIntroTimerRef.current);
      landingHomeIntroTimerRef.current = null;
    }

    const controls = globe.controls();
    controls.autoRotate = false;
    controls.autoRotateSpeed = 0;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableRotate = false;

    isLandingApproachAnimatingRef.current = true;
    const startedAt = performance.now();
    const currentView = globe.pointOfView();
    const startView: LandingCameraView = {
      lat: currentView.lat ?? LANDING_HOME_READY_VIEW.lat,
      lng: currentView.lng ?? LANDING_HOME_READY_VIEW.lng,
      altitude: currentView.altitude ?? LANDING_HOME_READY_VIEW.altitude,
    };
    const targetLngDelta = getShortestOrbitLngDelta(
      startView.lng,
      LANDING_HOME_APPROACH_VIEW.lng,
    );
    const approachTargetView: LandingCameraView = {
      lat: LANDING_HOME_APPROACH_VIEW.lat,
      lng: startView.lng + targetLngDelta,
      altitude: LANDING_HOME_APPROACH_VIEW.altitude,
    };

    const animateApproach = (now: number) => {
      const progress = Math.min(
        1,
        (now - startedAt) / LANDING_APPROACH_DURATION_MS,
      );
      const nextView = interpolateLandingView(
        startView,
        approachTargetView,
        smoothStep(progress),
      );

      globe.pointOfView(nextView, 0);

      if (progress < 1) {
        landingApproachAnimationFrameRef.current =
          window.requestAnimationFrame(animateApproach);
        return;
      }

      globe.pointOfView(LANDING_HOME_APPROACH_VIEW, 0);
      previousZoomAltitudeRef.current = LANDING_HOME_APPROACH_VIEW.altitude;
      setZoomAltitude(LANDING_HOME_APPROACH_VIEW.altitude);
      setViewCenter(getLandingViewCenter(LANDING_HOME_APPROACH_VIEW));
      landingApproachAnimationFrameRef.current = null;
      isLandingApproachAnimatingRef.current = false;
    };

    landingApproachAnimationFrameRef.current =
      window.requestAnimationFrame(animateApproach);

    return () => {
      if (landingApproachAnimationFrameRef.current !== null) {
        window.cancelAnimationFrame(landingApproachAnimationFrameRef.current);
        landingApproachAnimationFrameRef.current = null;
      }
      isLandingApproachAnimatingRef.current = false;
    };
  }, [isHomeLanding, isLoaded, landingApproachActive]);

  useEffect(() => {
    return () => {
      if (focusTransitionTimerRef.current) {
        clearTimeout(focusTransitionTimerRef.current);
      }
      if (subIssuePathTransitionTimerRef.current) {
        clearTimeout(subIssuePathTransitionTimerRef.current);
      }
      if (landingHomeIntroTimerRef.current) {
        clearTimeout(landingHomeIntroTimerRef.current);
      }
      if (landingApproachAnimationFrameRef.current !== null) {
        window.cancelAnimationFrame(landingApproachAnimationFrameRef.current);
        landingApproachAnimationFrameRef.current = null;
      }
      isLandingApproachAnimatingRef.current = false;
      if (modalIssueFocusTimerRef.current) {
        clearTimeout(modalIssueFocusTimerRef.current);
      }
      if (relatedCountryPerspectiveTimerRef.current) {
        clearTimeout(relatedCountryPerspectiveTimerRef.current);
      }
    };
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
  }, [
    applyAutoRotateByAltitude,
    mapDisplayMode,
    selectedSubIssueId,
    zoomAltitude,
  ]);

  useEffect(() => {
    setRightPanelCountry(selectedCountry?.properties.ISO_A3 ?? null);

    if (!selectedCountry) {
      setDismissedIssuePanelCountryId(null);
      setRequestedIssuePanelCountryId(null);
      setSelectedIssueId(null);
      setSelectedSubIssueId(null);
      setZoomAnchorIssueId(null);
      setSubIssueViewMode(null);
    }
  }, [selectedCountry?.properties.ISO_A3, setRightPanelCountry]);

  useEffect(() => {
    const nextMapViewContext = {
      selectedPlace,
      center: viewCenter,
      countryName: selectedCountry
        ? getLocalizedCountryName(selectedCountry)
        : null,
    };

    if (isSameMapViewContext(mapViewContextRef.current, nextMapViewContext)) {
      return;
    }

    mapViewContextRef.current = nextMapViewContext;
    if (mapViewContextTimerRef.current !== null) {
      window.clearTimeout(mapViewContextTimerRef.current);
    }

    mapViewContextTimerRef.current = window.setTimeout(() => {
      mapViewContextTimerRef.current = null;
      setMapViewContext(nextMapViewContext);
    }, 0);
  }, [
    getLocalizedCountryName,
    selectedCountry,
    selectedPlace,
    setMapViewContext,
    viewCenter,
  ]);

  useEffect(() => {
    return () => {
      if (mapViewContextTimerRef.current !== null) {
        window.clearTimeout(mapViewContextTimerRef.current);
        mapViewContextTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const previousRightPanel = previousRightPanelRef.current;
    const countryId = selectedCountry?.properties.ISO_A3 ?? null;
    const wasCurrentCountryPanelActive =
      countryId !== null &&
      previousRightPanel.countryId === countryId &&
      (previousRightPanel.open ||
        previousRightPanel.issueId !== null ||
        previousRightPanel.subIssueId !== null);
    const isRightPanelCleared =
      !rightPanel.open &&
      rightPanel.issueId === null &&
      rightPanel.subIssueId === null;
    const hasLocalPanelSelection =
      selectedIssueId !== null || selectedSubIssueId !== null;

    previousRightPanelRef.current = rightPanel;

    // 챗봇 같은 전역 액션이 패널을 닫아도 globe의 로컬 선택 상태가
    // 남아 있으면 다시 열리므로, 같은 닫기 의도로 동기화한다.
    if (
      wasCurrentCountryPanelActive &&
      isRightPanelCleared &&
      hasLocalPanelSelection
    ) {
      setDismissedIssuePanelCountryId(countryId);
      setRequestedIssuePanelCountryId(null);
      setSelectedIssueId(null);
      setSelectedSubIssueId(null);
      setZoomAnchorIssueId(null);
      setSubIssueViewMode(null);
      return;
    }

    if (!selectedCountry) {
      setRequestedIssuePanelCountryId(null);
      closeRightPanel();
      return;
    }

    const activeCountryId = selectedCountry.properties.ISO_A3;
    if (selectedSubIssueId && selectedIssueId) {
      openSubIssueRightPanel({
        countryId: activeCountryId,
        issueId: selectedIssueId,
        subIssueId: selectedSubIssueId,
      });
      return;
    }
    if (selectedIssueId) {
      openIssueRightPanel({
        countryId: activeCountryId,
        issueId: selectedIssueId,
      });
      return;
    }
    closeRightPanel();
  }, [
    closeRightPanel,
    openIssueRightPanel,
    openSubIssueRightPanel,
    rightPanel,
    selectedCountry,
    selectedIssueId,
    selectedSubIssueId,
  ]);

  const handleZoom = useCallback(
    (pov: { lat: number; lng: number; altitude: number }) => {
      if (isLandingApproachAnimatingRef.current) return;

      if (mapDisplayMode === "map") {
        applyAutoRotateByAltitude(pov.altitude);
        return;
      }

      const wasSubIssueZoomLevel =
        previousZoomAltitudeRef.current <=
        SUB_ISSUE_ZOOM_THRESHOLD + SUB_ISSUE_SPLIT_ZOOM_EPSILON;
      const isEnteringSubIssueZoomLevel =
        !wasSubIssueZoomLevel &&
        pov.altitude <= SUB_ISSUE_ZOOM_THRESHOLD + SUB_ISSUE_SPLIT_ZOOM_EPSILON;

      if (isEnteringSubIssueZoomLevel) {
        const pointerIssueId = resolveZoomAnchorIssueIdFromPointer();
        if (pointerIssueId) {
          setZoomAnchorIssueId(pointerIssueId);
        }
      }

      previousZoomAltitudeRef.current = pov.altitude;
      setZoomAltitude(pov.altitude);
      setViewCenter({ lat: pov.lat, lng: pov.lng });
      applyAutoRotateByAltitude(pov.altitude);
    },
    [
      SUB_ISSUE_SPLIT_ZOOM_EPSILON,
      SUB_ISSUE_ZOOM_THRESHOLD,
      applyAutoRotateByAltitude,
      mapDisplayMode,
      resolveZoomAnchorIssueIdFromPointer,
    ],
  );

  const startSubIssuePathTransition = useCallback((duration = 900) => {
    if (subIssuePathTransitionTimerRef.current) {
      clearTimeout(subIssuePathTransitionTimerRef.current);
    }

    setSubIssuePathTransitionDuration(duration);
    subIssuePathTransitionTimerRef.current = setTimeout(() => {
      setSubIssuePathTransitionDuration(0);
      subIssuePathTransitionTimerRef.current = null;
    }, duration + 180);
  }, []);

  const focusOnCoordinates = useCallback(
    (lat: number, lng: number, altitude: number, duration = 900) => {
      setIsFocusTransitioning(true);
      isLabelButtonHoveringRef.current = false;
      clearInteractiveLabelHover();
      if (globeStageRef.current) {
        globeStageRef.current.style.removeProperty("cursor");
      }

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
    [applyAutoRotateByAltitude, clearInteractiveLabelHover],
  );
  const resetGlobeView = useCallback(() => {
    setSelectedCountry(null);
    setSelectedIssueId(null);
    setSelectedSubIssueId(null);
    setDismissedIssuePanelCountryId(null);
    setRequestedIssuePanelCountryId(null);
    setZoomAnchorIssueId(null);
    setSubIssueViewMode(null);
    setSelectedPlace(null);
    setSelectedPlaceId(null);
    setHoverD(null);
    closeRightPanel();
    focusOnCoordinates(
      INITIAL_GLOBE_VIEW.lat,
      INITIAL_GLOBE_VIEW.lng,
      2.0,
      900,
    );
  }, [closeRightPanel, focusOnCoordinates]);

  useEffect(() => {
    if (!globeResetRequestId || !isLoaded || isLanding) return;

    resetGlobeView();
  }, [globeResetRequestId, isLanding, isLoaded, resetGlobeView]);

  const handlePlaceSearch = useCallback(async () => {
    const query = placeQuery.trim();
    if (!query) {
      setPlaceResults([]);
      setPlaceSearchError(null);
      return;
    }

    setIsPlaceSearching(true);
    setPlaceSearchError(null);
    try {
      const results = await searchPlacesByText(query);
      setPlaceResults(results);
      if (results.length === 0) {
        setPlaceSearchError("검색 결과가 없습니다.");
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "장소 검색 중 오류가 발생했습니다.";
      setPlaceSearchError(message);
    } finally {
      setIsPlaceSearching(false);
    }
  }, [placeQuery]);
  const focusOnPlace = useCallback(
    (place: PlaceSearchResult) => {
      setSelectedPlace(place);
      setSelectedPlaceId(place.id);
      setSelectedCountry(null);
      setSelectedIssueId(null);
      setSelectedSubIssueId(null);
      setZoomAnchorIssueId(null);
      setSubIssueViewMode(null);
      setHoverD(null);
      focusOnCoordinates(place.lat, place.lng, PLACE_FOCUS_GLOBE_ALTITUDE, 900);
    },
    [focusOnCoordinates],
  );
  useEffect(() => {
    if (!pendingMapLocationFocus || !isLoaded) return;

    focusOnPlace(pendingMapLocationFocus);
    clearPendingMapLocationFocus();
  }, [
    clearPendingMapLocationFocus,
    focusOnPlace,
    isLoaded,
    pendingMapLocationFocus,
  ]);
  const handleMapZoomOutToGlobe = useCallback(
    (center?: { lat: number; lng: number }) => {
      const fallbackCenter = selectedPlace
        ? { lat: selectedPlace.lat, lng: selectedPlace.lng }
        : viewCenter;
      const targetCenter = center ?? fallbackCenter;
      focusOnCoordinates(
        targetCenter.lat,
        targetCenter.lng,
        MAP_RETURN_GLOBE_ALTITUDE,
        650,
      );
    },
    [focusOnCoordinates, selectedPlace, viewCenter],
  );
  const getUiBiasedLng = useCallback(
    (lat: number, lng: number, altitude: number) =>
      normalizeLongitude(
        lng -
          calculateLngOffsetForRightPanel(lat, altitude) *
            COUNTRY_ISSUE_RIGHT_ROTATION_BIAS,
      ),
    [],
  );
  const getSubIssueBiasedLng = useCallback(
    (lat: number, lng: number, altitude: number) =>
      normalizeLongitude(
        lng -
          calculateLngOffsetForRightPanel(lat, altitude) *
            (rightPanel.open && isDesktopViewport
              ? SUB_ISSUE_RIGHT_PANEL_OPEN_ROTATION_BIAS
              : SUB_ISSUE_RIGHT_ROTATION_BIAS),
      ),
    [isDesktopViewport, rightPanel.open],
  );
  const focusCountryTop10View = useCallback(
    (
      country: CountryFeature | null,
      duration = 760,
      options: CountryTop10FocusOptions = {},
    ) => {
      if (!country) return;
      const targetLabel = labelData.find(
        (label) => label.iso === country.properties.ISO_A3,
      );
      const targetCenter =
        country.properties.ISO_A3 === "KOR"
          ? getInteriorPointFromRing(getPrimaryRing(country))
          : (targetLabel ?? getPolygonCenter(country));
      const targetAltitude = COUNTRY_TOP10_FOCUS_ALTITUDE;
      const targetLng =
        options.biasForRightPanel === false
          ? normalizeLongitude(targetCenter.lng)
          : getUiBiasedLng(targetCenter.lat, targetCenter.lng, targetAltitude);
      focusOnCoordinates(targetCenter.lat, targetLng, targetAltitude, duration);
    },
    [
      focusOnCoordinates,
      getInteriorPointFromRing,
      getPrimaryRing,
      getUiBiasedLng,
      labelData,
    ],
  );

  const modelSelectedIssueId =
    rightPanel.open && rightPanel.issueId
      ? rightPanel.issueId
      : selectedIssueId;
  const modelSelectedSubIssueId =
    rightPanel.open && rightPanel.subIssueId
      ? rightPanel.subIssueId
      : selectedSubIssueId;

  const {
    centerCountry,
    countryIssueByIso,
    countryNameByIso,
    labelCenterByIso,
    panelBackgroundKnowledge,
    panelIssueSummary,
    panelPersonalizedImpact,
    panelRelatedCountryGenerationState,
    panelSummaryGenerationState,
    relatedCountries,
    relatedCountryCodes,
    requestCountryIssueFeed,
    selectedCountryIssue,
    selectedIssue,
    selectedSubIssue,
  } = useGlobeIssueModel({
    countries,
    labelData,
    viewCenter,
    selectedCountry,
    selectedIssueId: modelSelectedIssueId,
    selectedSubIssueId: modelSelectedSubIssueId,
    getLocalizedCountryName,
  });
  const getCountryCenterByIso = useCallback(
    (iso: string) => {
      const labelCenter = labelCenterByIso.get(iso);
      if (labelCenter) return labelCenter;

      const country = countries.find((item) => item.properties.ISO_A3 === iso);
      return country ? getPolygonCenter(country) : null;
    },
    [countries, labelCenterByIso],
  );
  const relatedCountryLinkPaths = useMemo<CountryOutlinePath[]>(() => {
    if (!isRelatedCountryLinkViewOpen || !selectedCountry) return [];

    const sourceCenter = getCountryCenterByIso(
      selectedCountry.properties.ISO_A3,
    );
    if (!sourceCenter) return [];

    return relatedCountries.flatMap<CountryOutlinePath>((country) => {
      const targetCenter = getCountryCenterByIso(country.iso);
      if (!targetCenter) return [];

      return [
        {
          id: `related-link-${selectedCountry.properties.ISO_A3}-${country.iso}`,
          kind: "relatedCountryLink" as const,
          tone: getRelatedCountryLinkTone(country),
          points: getRelatedCountryLinkPathPoints(sourceCenter, targetCenter),
        },
      ];
    });
  }, [
    getCountryCenterByIso,
    isRelatedCountryLinkViewOpen,
    relatedCountries,
    selectedCountry,
  ]);
  const handleRelatedCountryPerspectiveOpen = useCallback(
    (countryIso: string) => {
      if (relatedCountryPerspectiveTimerRef.current) {
        clearTimeout(relatedCountryPerspectiveTimerRef.current);
        relatedCountryPerspectiveTimerRef.current = null;
      }
      setRequestedRelatedCountryPerspectiveIso(null);
      setFocusedRelatedCountryOutlineIso(countryIso);

      if (!isRelatedCountryLinkViewOpen) {
        setIsRelatedCountryLinkViewOpen(true);
        startSubIssuePathTransition(900);
      }

      const targetCenter = getCountryCenterByIso(countryIso);
      if (!targetCenter) {
        relatedCountryPerspectiveTimerRef.current = setTimeout(() => {
          setRequestedRelatedCountryPerspectiveIso(countryIso);
          relatedCountryPerspectiveTimerRef.current = null;
        }, 0);
        return;
      }

      const targetAltitude = 0.72;
      focusOnCoordinates(
        targetCenter.lat,
        getUiBiasedLng(targetCenter.lat, targetCenter.lng, targetAltitude),
        targetAltitude,
        900,
      );

      relatedCountryPerspectiveTimerRef.current = setTimeout(() => {
        setRequestedRelatedCountryPerspectiveIso(countryIso);
        relatedCountryPerspectiveTimerRef.current = null;
      }, 960);
    },
    [
      focusOnCoordinates,
      getCountryCenterByIso,
      getUiBiasedLng,
      isRelatedCountryLinkViewOpen,
      startSubIssuePathTransition,
    ],
  );
  const handleRelatedCountryPerspectiveClose = useCallback(() => {
    if (relatedCountryPerspectiveTimerRef.current) {
      clearTimeout(relatedCountryPerspectiveTimerRef.current);
      relatedCountryPerspectiveTimerRef.current = null;
    }
    setRequestedRelatedCountryPerspectiveIso(null);
    setFocusedRelatedCountryOutlineIso(null);
  }, []);
  const relatedCountryLinkLabels = useMemo<LabelData[]>(() => {
    if (!isRelatedCountryLinkViewOpen || !selectedCountry || !selectedIssue) {
      return [];
    }

    const sourceCenter = getCountryCenterByIso(
      selectedCountry.properties.ISO_A3,
    );
    const sourceLabel = sourceCenter
      ? [
          {
            id: `related-link-source-${selectedCountry.properties.ISO_A3}-${selectedSubIssue?.id ?? selectedIssue.id}`,
            lat: sourceCenter.lat,
            lng: sourceCenter.lng,
            issueTitle: selectedSubIssue?.title ?? selectedIssue.title,
            iso: selectedCountry.properties.ISO_A3,
            kind: "issue" as const,
            issueId: selectedIssue.id,
            subIssueId: selectedSubIssue?.id,
            isActive: true,
            visualScale: 1.08,
            altitude: 0.09,
          } satisfies LabelData,
        ]
      : [];

    const targetLabels = relatedCountries.flatMap<LabelData>((country) => {
      const targetCenter = getCountryCenterByIso(country.iso);
      if (!targetCenter) return [];
      const targetCountryFeature = countries.find(
        (item) => item.properties.ISO_A3 === country.iso,
      );
      const isoAlpha2 = normalizeCountryIso2(
        targetCountryFeature?.properties.ISO_A2 ?? country.iso,
      );

      return [
        {
          id: `related-link-target-${country.iso}-${selectedSubIssue?.id ?? selectedIssue.id}`,
          lat: targetCenter.lat,
          lng: targetCenter.lng,
          issueTitle: country.name,
          iso: country.iso,
          countryName: country.name,
          kind: "relatedCountry" as const,
          relatedCountryTone: getRelatedCountryLinkTone(country),
          flagIconUrl: isoAlpha2
            ? `/api/flags/${isoAlpha2.toLowerCase()}.png?size=icon`
            : undefined,
          visualScale: 1.02,
          altitude: 0.12,
          onClick: () => {
            handleRelatedCountryPerspectiveOpen(country.iso);
          },
        } satisfies LabelData,
      ];
    });

    return [...sourceLabel, ...targetLabels];
  }, [
    getCountryCenterByIso,
    countries,
    isRelatedCountryLinkViewOpen,
    relatedCountries,
    selectedCountry,
    selectedIssue,
    selectedSubIssue,
    handleRelatedCountryPerspectiveOpen,
  ]);
  useEffect(() => {
    if (
      !selectedCountry ||
      !selectedCountryIssue ||
      !rightPanel.open ||
      rightPanel.mode !== "subissue" ||
      !rightPanel.issueId ||
      !rightPanel.subIssueId ||
      rightPanel.countryId !== selectedCountry.properties.ISO_A3
    ) {
      return;
    }

    const targetIssue = selectedCountryIssue.issues.find(
      (issue) => issue.id === rightPanel.issueId,
    );
    const hasTargetSubIssue = targetIssue?.subIssues.some(
      (subIssue) => subIssue.id === rightPanel.subIssueId,
    );

    if (!targetIssue || !hasTargetSubIssue) {
      return;
    }

    const pendingLocalSubIssueId = pendingLocalSubIssueSelectionRef.current;
    if (pendingLocalSubIssueId) {
      if (rightPanel.subIssueId === pendingLocalSubIssueId) {
        pendingLocalSubIssueSelectionRef.current = null;
      } else {
        return;
      }
    }

    if (
      selectedIssueId === rightPanel.issueId &&
      selectedSubIssueId === rightPanel.subIssueId
    ) {
      return;
    }

    setSelectedIssueId(rightPanel.issueId);
    setSelectedSubIssueId(rightPanel.subIssueId);
    setZoomAnchorIssueId(rightPanel.issueId);
  }, [
    rightPanel.countryId,
    rightPanel.issueId,
    rightPanel.mode,
    rightPanel.open,
    rightPanel.subIssueId,
    selectedCountry,
    selectedCountryIssue,
    selectedIssueId,
    selectedSubIssueId,
  ]);
  useEffect(() => {
    if (!selectedCountry || selectedIssueId) return;

    const countryId = selectedCountry.properties.ISO_A3;
    if (requestedIssuePanelCountryId !== countryId) return;
    if (dismissedIssuePanelCountryId === countryId) return;

    const defaultIssueId = selectedCountryIssue?.issues[0]?.id ?? null;
    if (!defaultIssueId) return;

    setSelectedIssueId(defaultIssueId);
  }, [
    dismissedIssuePanelCountryId,
    requestedIssuePanelCountryId,
    selectedCountry,
    selectedCountryIssue,
    selectedIssueId,
  ]);
  useEffect(() => {
    relatedCountryCodesRef.current = relatedCountryCodes;
  }, [relatedCountryCodes]);
  useEffect(() => {
    setIsRelatedCountryLinkViewOpen(false);
    setRequestedRelatedCountryPerspectiveIso(null);
    setFocusedRelatedCountryOutlineIso(null);
  }, [
    modelSelectedIssueId,
    modelSelectedSubIssueId,
    selectedCountry?.properties.ISO_A3,
  ]);
  const { getCountryFocusAltitude, getIssueFocusAltitudeByCountryAltitude } =
    useGlobeCountryFocusAltitude(countries);
  const centerCountryIssueZoomThreshold = useMemo(() => {
    if (!centerCountry) return COUNTRY_FOCUS_ALTITUDE;
    return getCountryFocusAltitude(centerCountry) + VISIBILITY_THRESHOLD_BUFFER;
  }, [VISIBILITY_THRESHOLD_BUFFER, centerCountry, getCountryFocusAltitude]);
  useEffect(() => {
    if (!centerCountry) return;
    if (isFocusTransitioning) return;
    if (requestedIssuePanelCountryId !== null || rightPanel.open) return;
    if (suppressCenterCountryAutoSelectRef.current) return;
    if (selectedPlace) return;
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
    isFocusTransitioning,
    requestedIssuePanelCountryId,
    rightPanel.open,
    selectedPlace,
    selectedIssueId,
    selectedSubIssueId,
    selectedCountry?.properties.ISO_A3,
    zoomAltitude,
  ]);
  const isCountryIssueVisible =
    Boolean(selectedCountry) &&
    zoomAltitude <=
      SUB_ISSUE_SPLIT_ZOOM_THRESHOLD + SUB_ISSUE_SPLIT_ZOOM_EPSILON;
  const hideMainIssuesByZoom = zoomAltitude > MAIN_ISSUE_HIDE_ALTITUDE;
  const hideMainIssuesInSubIssueDetail = Boolean(selectedSubIssueId);
  const hideDefaultMainIssueLabels =
    hideMainIssuesByZoom || hideMainIssuesInSubIssueDetail;
  const isCountryInteractionDisabled = Boolean(
    selectedIssueId || selectedSubIssueId,
  );
  const isSubIssueZoomLevel =
    Boolean(selectedCountry) &&
    zoomAltitude <= SUB_ISSUE_ZOOM_THRESHOLD + SUB_ISSUE_SPLIT_ZOOM_EPSILON;
  const subIssueDensityLimit = useMemo(() => {
    if (!isSubIssueZoomLevel) return 0;
    return 10;
  }, [isSubIssueZoomLevel]);
  useEffect(() => {
    if (!selectedCountry || !selectedIssueId) {
      if (subIssueViewMode !== null) {
        setSubIssueViewMode(null);
      }
      return;
    }

    if (subIssueViewMode === "drilldown") {
      return;
    }

    if (subIssueViewMode === "zoom") {
      setSubIssueViewMode(null);
    }
  }, [selectedCountry, selectedIssueId, subIssueViewMode]);
  const isKoreaSegmentationActive =
    ENABLE_KOREA_SEGMENTATION &&
    selectedCountry?.properties.ISO_A3 === "KOR" &&
    isCountryIssueVisible &&
    Boolean(selectedIssueId) &&
    !selectedSubIssueId;
  const { koreaAllSubIssueRegions, koreaInteriorCenter, koreaIssueRegions } =
    useKoreaIssueRegions({
      isKoreaSegmentationActive,
      selectedCountry,
      selectedCountryIssue,
    });

  useEffect(() => {
    if (!isCountryInteractionDisabled) return;
    if (!hoverD) return;
    if ((hoverD?.properties.__layer ?? "country") !== "country") return;
    setHoverD(null);
  }, [hoverD, isCountryInteractionDisabled]);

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

  const {
    displayPolygons,
    getPolygonCapColor,
    getPolygonSideColor,
    getPolygonStrokeColor,
    getPolygonAltitude,
    countryOutlinePaths,
    getCountryOutlinePathColor,
    getCountryOutlinePathStroke,
    handlePolygonHover,
  } = useGlobePolygons({
    colors: GLOBE_ISSUE_COLORS,
    countries,
    isCountryInteractionDisabled,
    countryOutlineModeAltitude: COUNTRY_OUTLINE_MODE_ALTITUDE,
    zoomAltitude,
    isKoreaSegmentationActive,
    isSubIssueZoomLevel,
    selectedCountry,
    focusedRelatedCountryIso: focusedRelatedCountryOutlineIso,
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
  });
  const subIssueDrillDownAltitude = Math.max(
    0.12,
    Math.min(SUB_ISSUE_LIST_FOCUS_ALTITUDE, SUB_ISSUE_ZOOM_THRESHOLD - 0.001),
  );
  const handleIssueDrillDownStart = useCallback(
    (issueId: string) => {
      setSubIssueViewMode("drilldown");
      setZoomAnchorIssueId(issueId);
      startSubIssuePathTransition(900);
    },
    [startSubIssuePathTransition],
  );
  const { issueLabels, displayLabels } = useGlobeLabels({
    isLanding,
    isCountryIssueVisible,
    isSubIssueZoomLevel,
    subIssueDensityLimit,
    hideMainIssueLabels: hideDefaultMainIssueLabels,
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
    onIssueDrillDownStart: handleIssueDrillDownStart,
    hideLabelsDuringTransition:
      Boolean(selectedSubIssueId) && isFocusTransitioning,
  });
  const presentationDisplayLabels = isRelatedCountryLinkViewOpen
    ? relatedCountryLinkLabels
    : displayLabels;
  const {
    scaledDisplayLabels,
    subIssueConnectionPaths,
    countryTopIssueCalloutPaths,
  } = useGlobeLabelPresentation({
    displayLabels: presentationDisplayLabels,
    isSubIssueZoomLevel,
    selectedIssue,
    selectedIssueId,
    zoomAltitude,
  });
  const globePaths = useMemo(
    () => [
      ...countryOutlinePaths,
      ...countryTopIssueCalloutPaths,
      ...subIssueConnectionPaths,
      ...relatedCountryLinkPaths,
    ],
    [
      countryOutlinePaths,
      countryTopIssueCalloutPaths,
      relatedCountryLinkPaths,
      subIssueConnectionPaths,
    ],
  );
  const renderCountryLabelElement = useCallback(
    (d: object) => {
      const label = d as LabelData;
      const element = buildCountryLabelElement(label);

      if (
        label.kind === "relatedCountry" &&
        label.iso === requestedRelatedCountryPerspectiveIso
      ) {
        element.style.opacity = "0";
        element.style.pointerEvents = "none";
      }

      return element;
    },
    [requestedRelatedCountryPerspectiveIso],
  );

  const {
    focusOnCountry: focusOnCountryBase,
    handleIssueSelect: handleIssueSelectBase,
    handleIssueDrillDown: handleIssueDrillDownBase,
    handleSubIssueSelect: handleSubIssueSelectBase,
    handlePolygonClick: handlePolygonClickBase,
    filteredCountries,
  } = useGlobeFocusHandlers({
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
    countryClickFocusAltitude: COUNTRY_CLICK_FOCUS_ALTITUDE,
    countryTop10FocusAltitude: COUNTRY_TOP10_FOCUS_ALTITUDE,
    subIssueZoomThreshold: SUB_ISSUE_ZOOM_THRESHOLD,
    subIssueListFocusAltitude: SUB_ISSUE_LIST_FOCUS_ALTITUDE,
    getIssueFocusAltitude,
    getSubIssueFocusAltitude,
    getUiBiasedLng,
    getSubIssueBiasedLng,
    getPrimaryRing,
    getInteriorPointFromRing,
    focusOnCoordinates,
    lastLayerClickAtRef,
    setHoverD,
    setSelectedCountry,
    setSelectedIssueId,
    setSelectedSubIssueId,
  });
  const focusOnCountry = useCallback(
    (country: CountryFeature) => {
      setDismissedIssuePanelCountryId(null);
      setRequestedIssuePanelCountryId(country.properties.ISO_A3);
      setSubIssueViewMode(null);
      setZoomAnchorIssueId(null);
      focusOnCountryBase(country);
    },
    [focusOnCountryBase],
  );
  const focusOnCountrySearchPreview = useCallback(
    (country: CountryFeature) => {
      setDismissedIssuePanelCountryId(country.properties.ISO_A3);
      setRequestedIssuePanelCountryId(null);
      setSubIssueViewMode(null);
      setZoomAnchorIssueId(null);
      setSelectedIssueId(null);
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
      const targetAltitude = COUNTRY_SEARCH_FOCUS_ALTITUDE;
      const targetLng = getUiBiasedLng(
        targetCenter.lat,
        targetCenter.lng,
        targetAltitude,
      );
      focusOnCoordinates(targetCenter.lat, targetLng, targetAltitude, 900);
    },
    [
      focusOnCoordinates,
      getInteriorPointFromRing,
      getPrimaryRing,
      getUiBiasedLng,
      labelData,
    ],
  );
  const handleIssueSelect = useCallback(
    (issueId: string) => {
      setDismissedIssuePanelCountryId(null);
      setRequestedIssuePanelCountryId(null);
      setSubIssueViewMode(null);
      setZoomAnchorIssueId(issueId);
      handleIssueSelectBase(issueId);
    },
    [handleIssueSelectBase],
  );
  const handleIssueDrillDown = useCallback(
    (issueId: string) => {
      setDismissedIssuePanelCountryId(null);
      setRequestedIssuePanelCountryId(null);
      handleIssueDrillDownStart(issueId);
      handleIssueDrillDownBase(issueId);
    },
    [handleIssueDrillDownBase, handleIssueDrillDownStart],
  );
  const handleSubIssueSelect = useCallback(
    (subIssueId: string) => {
      setDismissedIssuePanelCountryId(null);
      setRequestedIssuePanelCountryId(null);
      const ownerIssue =
        selectedCountryIssue?.issues.find((issue) =>
          issue.subIssues.some((subIssue) => subIssue.id === subIssueId),
        ) ?? null;
      if (selectedCountry && ownerIssue) {
        pendingLocalSubIssueSelectionRef.current = subIssueId;
        openSubIssueRightPanel({
          countryId: selectedCountry.properties.ISO_A3,
          issueId: ownerIssue.id,
          subIssueId,
        });
      }
      handleSubIssueSelectBase(subIssueId);
    },
    [
      handleSubIssueSelectBase,
      openSubIssueRightPanel,
      selectedCountry,
      selectedCountryIssue,
    ],
  );
  const handleRelatedCountryLinkViewToggle = useCallback(() => {
    const shouldOpen = !isRelatedCountryLinkViewOpen;
    setIsRelatedCountryLinkViewOpen(shouldOpen);
    startSubIssuePathTransition(shouldOpen ? 900 : 420);

    if (!shouldOpen) {
      handleRelatedCountryPerspectiveClose();

      const currentCountryId = selectedCountry?.properties.ISO_A3 ?? null;
      const panelSelectionBelongsToCurrentCountry =
        rightPanel.open &&
        rightPanel.countryId === currentCountryId &&
        Boolean(rightPanel.issueId);
      const targetSubIssueId = panelSelectionBelongsToCurrentCountry
        ? rightPanel.subIssueId
        : selectedSubIssueId;
      const targetIssueId = panelSelectionBelongsToCurrentCountry
        ? rightPanel.issueId
        : selectedIssueId;

      if (targetSubIssueId) {
        handleSubIssueSelect(targetSubIssueId);
        return;
      }

      if (targetIssueId) {
        handleIssueDrillDown(targetIssueId);
        return;
      }

      setSubIssueViewMode(null);
      setZoomAnchorIssueId(null);
      pendingLocalSubIssueSelectionRef.current = null;
      focusCountryTop10View(selectedCountry, 760);
      return;
    }

    if (!selectedCountry) return;

    const sourceCenter = getCountryCenterByIso(
      selectedCountry.properties.ISO_A3,
    );
    if (!sourceCenter) return;

    const visiblePoints = [
      sourceCenter,
      ...relatedCountries
        .map((country) => getCountryCenterByIso(country.iso))
        .filter(
          (point): point is { lat: number; lng: number } => point !== null,
        ),
    ];
    const target = getRelatedCountryLinkViewTarget(visiblePoints);
    focusOnCoordinates(
      target.lat,
      getUiBiasedLng(target.lat, target.lng, target.altitude),
      target.altitude,
      900,
    );
  }, [
    focusOnCoordinates,
    focusCountryTop10View,
    getCountryCenterByIso,
    getUiBiasedLng,
    handleRelatedCountryPerspectiveClose,
    handleIssueDrillDown,
    handleSubIssueSelect,
    isRelatedCountryLinkViewOpen,
    relatedCountries,
    rightPanel.countryId,
    rightPanel.issueId,
    rightPanel.open,
    rightPanel.subIssueId,
    selectedCountry,
    selectedIssueId,
    selectedSubIssueId,
    startSubIssuePathTransition,
  ]);
  const handleCloseRightPanel = useCallback(() => {
    const targetCountryId =
      rightPanel.countryId ?? selectedCountry?.properties.ISO_A3 ?? null;
    const targetCountry =
      (targetCountryId
        ? countries.find(
            (country) => country.properties.ISO_A3 === targetCountryId,
          )
        : null) ?? selectedCountry;

    if (targetCountryId) {
      setDismissedIssuePanelCountryId(targetCountryId);
    }
    setRequestedIssuePanelCountryId(null);
    setSubIssueViewMode(null);
    setZoomAnchorIssueId(null);
    setSelectedIssueId(null);
    setSelectedSubIssueId(null);
    if (targetCountry) {
      setSelectedCountry(targetCountry);
    }
    setHoverD(null);
    pendingLocalSubIssueSelectionRef.current = null;
    closeRightPanel();
    focusCountryTop10View(targetCountry, 760, { biasForRightPanel: false });
  }, [
    closeRightPanel,
    countries,
    focusCountryTop10View,
    rightPanel.countryId,
    selectedCountry,
  ]);
  const handlePolygonClick = useCallback(
    (d: object) => {
      const feature = d as RenderPolygonFeature;
      const layer = feature.properties.__layer ?? "country";
      setDismissedIssuePanelCountryId(null);

      if (layer === "issue" && feature.properties.__issueId) {
        setRequestedIssuePanelCountryId(null);
        handleIssueDrillDownStart(feature.properties.__issueId);
      } else if (layer !== "subIssue") {
        setRequestedIssuePanelCountryId(feature.properties.ISO_A3);
        setSubIssueViewMode(null);
        setZoomAnchorIssueId(null);
      } else {
        setRequestedIssuePanelCountryId(null);
      }
      handlePolygonClickBase(d);
    },
    [handleIssueDrillDownStart, handlePolygonClickBase],
  );
  const handleIssueSelectRef = useRef(handleIssueSelect);
  useEffect(() => {
    handleIssueSelectRef.current = handleIssueSelect;
  }, [handleIssueSelect]);
  const handleIssueDrillDownRef = useRef(handleIssueDrillDown);
  useEffect(() => {
    handleIssueDrillDownRef.current = handleIssueDrillDown;
  }, [handleIssueDrillDown]);
  const handleSubIssueSelectRef = useRef(handleSubIssueSelect);
  useEffect(() => {
    handleSubIssueSelectRef.current = handleSubIssueSelect;
  }, [handleSubIssueSelect]);

  useEffect(() => {
    if (!pendingCountryFocus || countries.length === 0) return;

    const targetCountry = countries.find(
      (country) => country.properties.ISO_A3 === pendingCountryFocus.countryId,
    );
    if (!targetCountry) {
      clearPendingCountryFocus();
      return;
    }

    focusOnCountry(targetCountry);
    clearPendingCountryFocus();
  }, [
    clearPendingCountryFocus,
    countries,
    focusOnCountry,
    pendingCountryFocus,
  ]);

  useEffect(() => {
    if (!pendingIssueFocus || countries.length === 0) return;

    const targetCountry = countries.find(
      (country) => country.properties.ISO_A3 === pendingIssueFocus.countryId,
    );
    if (!targetCountry) {
      clearPendingIssueFocus();
      return;
    }

    requestCountryIssueFeed(pendingIssueFocus.countryId, {
      force: true,
      pipelineRunId: pendingIssueFocus.pipelineRunId,
    });
    const isAlreadyFocusedCountry =
      selectedCountry?.properties.ISO_A3 === pendingIssueFocus.countryId;

    if (!isAlreadyFocusedCountry) {
      focusOnCountry(targetCountry);
    }
    setPendingModalIssueFocus({
      countryId: pendingIssueFocus.countryId,
      issueId: pendingIssueFocus.issueId,
      openSubIssueList: pendingIssueFocus.openSubIssueList,
      waitForCountryFocus: !isAlreadyFocusedCountry,
    });
    clearPendingIssueFocus();
  }, [
    clearPendingIssueFocus,
    countries,
    focusOnCountry,
    pendingIssueFocus,
    requestCountryIssueFeed,
    selectedCountry?.properties.ISO_A3,
  ]);

  useEffect(() => {
    if (!pendingSubIssueFocus || countries.length === 0) return;

    const targetCountry = countries.find(
      (country) => country.properties.ISO_A3 === pendingSubIssueFocus.countryId,
    );
    if (!targetCountry) {
      clearPendingSubIssueFocus();
      return;
    }

    focusOnCountry(targetCountry);
    setPendingModalIssueFocus({
      countryId: pendingSubIssueFocus.countryId,
      issueId: pendingSubIssueFocus.issueId,
      subIssueId: pendingSubIssueFocus.subIssueId,
      waitForCountryFocus: true,
    });
    clearPendingSubIssueFocus();
  }, [
    clearPendingSubIssueFocus,
    countries,
    focusOnCountry,
    pendingSubIssueFocus,
  ]);

  useEffect(() => {
    if (!pendingModalIssueFocus) return;
    if (
      selectedCountry?.properties.ISO_A3 !== pendingModalIssueFocus.countryId
    ) {
      return;
    }
    const targetIssue = selectedCountryIssue?.issues.find(
      (issue) => issue.id === pendingModalIssueFocus.issueId,
    );
    if (!targetIssue) {
      return;
    }
    if (
      pendingModalIssueFocus.subIssueId &&
      !targetIssue.subIssues.some(
        (subIssue) => subIssue.id === pendingModalIssueFocus.subIssueId,
      )
    ) {
      return;
    }

    if (modalIssueFocusTimerRef.current) {
      clearTimeout(modalIssueFocusTimerRef.current);
    }

    modalIssueFocusTimerRef.current = setTimeout(
      () => {
        if (pendingModalIssueFocus.subIssueId) {
          setSelectedIssueId(pendingModalIssueFocus.issueId);
          setSelectedSubIssueId(pendingModalIssueFocus.subIssueId);
          handleSubIssueSelectRef.current(pendingModalIssueFocus.subIssueId);
        } else if (pendingModalIssueFocus.openSubIssueList) {
          handleIssueDrillDownRef.current(pendingModalIssueFocus.issueId);
        } else {
          handleIssueSelectRef.current(pendingModalIssueFocus.issueId);
        }
        setPendingModalIssueFocus(null);
        modalIssueFocusTimerRef.current = null;
      },
      pendingModalIssueFocus.waitForCountryFocus ? 980 : 0,
    );
  }, [
    pendingModalIssueFocus,
    selectedCountry?.properties.ISO_A3,
    selectedCountryIssue,
  ]);

  const { hoverCountryIso2, hoverLayer, hoverSubtitle, hoverTitle } =
    useGlobeHoverContent({
      countryIssueByIso,
      getLocalizedCountryName,
      hoverD,
      selectedIssue,
    });
  const selectedCountryId = selectedCountry?.properties.ISO_A3 ?? null;
  const isIssuePanelDismissed =
    selectedCountryId !== null &&
    dismissedIssuePanelCountryId === selectedCountryId;
  const shouldShowCountryIssueStatusPanel = Boolean(
    selectedCountry &&
      selectedCountryIssue &&
      selectedCountryId === requestedIssuePanelCountryId &&
      selectedCountryIssue.issues.length === 0 &&
      selectedCountryIssue.issueFeedStatus?.kind !== "ready" &&
      !isIssuePanelDismissed,
  );
  const shouldHideIssuePanelByZoom =
    hideMainIssuesByZoom &&
    !rightPanel.subIssueId &&
    !selectedSubIssueId &&
    !shouldShowCountryIssueStatusPanel;
  const isIssuePanelOpen = Boolean(
    selectedCountry &&
      selectedCountryIssue &&
      (rightPanel.open || shouldShowCountryIssueStatusPanel) &&
      !shouldHideIssuePanelByZoom,
  );

  useEffect(() => {
    setIssuePanelVisible(isIssuePanelOpen);
  }, [isIssuePanelOpen, setIssuePanelVisible]);

  useEffect(() => {
    return () => {
      setIssuePanelVisible(false);
    };
  }, [setIssuePanelVisible]);

  const requestedPanelIssueId = rightPanel.issueId ?? selectedIssueId;
  const panelSelectedIssueId = selectedCountryIssue?.issues.some(
    (issue) => issue.id === requestedPanelIssueId,
  )
    ? requestedPanelIssueId
    : (selectedIssue?.id ?? null);
  const panelSelectedIssue = panelSelectedIssueId
    ? (selectedCountryIssue?.issues.find(
        (issue) => issue.id === panelSelectedIssueId,
      ) ?? null)
    : null;
  const requestedPanelSubIssueId = rightPanel.subIssueId ?? selectedSubIssueId;
  const panelSelectedSubIssueId = panelSelectedIssue?.subIssues.some(
    (subIssue) => subIssue.id === requestedPanelSubIssueId,
  )
    ? requestedPanelSubIssueId
    : null;
  const isDetailMode = Boolean(panelSelectedSubIssueId);
  const handleReturnToTop10 = useCallback(() => {
    const targetIssueId = panelSelectedIssueId ?? selectedIssueId;
    if (!selectedCountry || !targetIssueId) {
      setSubIssueViewMode(null);
      setSelectedSubIssueId(null);
      setZoomAnchorIssueId(null);
      pendingLocalSubIssueSelectionRef.current = null;
      focusCountryTop10View(selectedCountry);
      return;
    }

    openIssueRightPanel({
      countryId: selectedCountry.properties.ISO_A3,
      issueId: targetIssueId,
    });
    setSubIssueViewMode(null);
    setSelectedSubIssueId(null);
    pendingLocalSubIssueSelectionRef.current = null;
    handleIssueDrillDown(targetIssueId);
  }, [
    focusCountryTop10View,
    handleIssueDrillDown,
    openIssueRightPanel,
    panelSelectedIssueId,
    selectedCountry,
    selectedIssueId,
  ]);
  const handleBackFromDetail = useCallback(() => {
    handleReturnToTop10();
  }, [handleReturnToTop10]);
  const handleArticleTitlesRefresh = useCallback(() => {
    if (!selectedCountry) return;

    requestCountryIssueFeed(selectedCountry.properties.ISO_A3, {
      force: true,
    });
  }, [requestCountryIssueFeed, selectedCountry]);
  const handleGlobeBackgroundClick = useCallback(() => {
    if (!selectedCountry) return;
    if (isSubIssueZoomLevel || selectedSubIssueId) {
      handleReturnToTop10();
      return;
    }
    if (isIssuePanelOpen) {
      handleCloseRightPanel();
    }
  }, [
    handleCloseRightPanel,
    handleReturnToTop10,
    isIssuePanelOpen,
    isSubIssueZoomLevel,
    selectedCountry,
    selectedSubIssueId,
  ]);
  const shouldUseMainLayoutForHomeLanding = isHomeLanding;
  const { globeCanvasWidth, rightPanelWidthCss, totalGlobeShiftPx } =
    useGlobeLayoutMetrics({
      isDesktopViewport,
      isIssuePanelOpen,
      isLanding: isLanding && !shouldUseMainLayoutForHomeLanding,
      panelSelectedSubIssueId,
      viewportWidth: viewportSize.width,
    });

  return (
    <GlobeVisualizationView
      isLanding={isLanding}
      landingVariant={landingVariant}
      landingApproachActive={landingApproachActive}
      landingEntryActive={isLandingEntryActive}
      hoverD={hoverD}
      hoverCountryIso2={hoverCountryIso2}
      hoverLayer={hoverLayer}
      hoverTitle={hoverTitle}
      hoverSubtitle={hoverSubtitle}
      globeStageRef={globeStageRef}
      globeCanvasWidth={globeCanvasWidth}
      totalGlobeShiftPx={totalGlobeShiftPx}
      isLoaded={isLoaded}
      viewportHeight={viewportSize.height}
      globeRef={globeEl}
      displayPolygons={displayPolygons}
      getPolygonCapColor={getPolygonCapColor}
      getPolygonSideColor={getPolygonSideColor}
      getPolygonStrokeColor={getPolygonStrokeColor}
      getPolygonAltitude={getPolygonAltitude}
      countryOutlinePaths={globePaths}
      getCountryOutlinePathColor={getCountryOutlinePathColor}
      getCountryOutlinePathStroke={getCountryOutlinePathStroke}
      pathTransitionDuration={subIssuePathTransitionDuration}
      onPolygonHover={handlePolygonHover}
      onPolygonClick={handlePolygonClick}
      onGlobeBackgroundClick={handleGlobeBackgroundClick}
      onZoom={handleZoom}
      hideInterface={hideInterface}
      displayLabels={hideInterface ? [] : scaledDisplayLabels}
      renderCountryLabelElement={renderCountryLabelElement}
      isIssuePanelOpen={isIssuePanelOpen}
      selectedCountry={selectedCountry}
      selectedCountryIssue={selectedCountryIssue}
      selectedIssue={selectedIssue}
      panelSelectedIssueId={panelSelectedIssueId}
      panelSelectedSubIssueId={panelSelectedSubIssueId}
      rightPanelWidthCss={rightPanelWidthCss}
      panelIssueSummary={panelIssueSummary}
      panelBackgroundKnowledge={panelBackgroundKnowledge}
      panelSummaryGenerationState={panelSummaryGenerationState}
      panelPersonalizedImpact={panelPersonalizedImpact}
      relatedCountries={relatedCountries}
      relatedCountryGenerationState={panelRelatedCountryGenerationState}
      isRelatedCountryLinkViewOpen={isRelatedCountryLinkViewOpen}
      requestedRelatedCountryPerspectiveIso={
        requestedRelatedCountryPerspectiveIso
      }
      getLocalizedCountryName={getLocalizedCountryName}
      onCloseRightPanel={handleCloseRightPanel}
      onIssueSelect={handleIssueSelect}
      onIssueDrillDown={handleIssueDrillDown}
      onSubIssueSelect={handleSubIssueSelect}
      onArticleTitlesRefresh={handleArticleTitlesRefresh}
      onRelatedCountryLinkViewToggle={handleRelatedCountryLinkViewToggle}
      onRelatedCountryPerspectiveOpen={handleRelatedCountryPerspectiveOpen}
      onRelatedCountryPerspectiveClose={handleRelatedCountryPerspectiveClose}
      onBackFromDetail={handleBackFromDetail}
      onReturnToTop10={handleReturnToTop10}
      isDetailMode={isDetailMode}
      isSubIssueZoomLevel={isSubIssueZoomLevel}
      subIssueViewMode={subIssueViewMode}
      countryQuery={countryQuery}
      filteredCountries={filteredCountries}
      placeQuery={placeQuery}
      placeResults={placeResults}
      selectedPlaceId={selectedPlaceId}
      isPlaceSearching={isPlaceSearching}
      placeSearchError={placeSearchError}
      selectedCountryIso={selectedCountry?.properties.ISO_A3 ?? null}
      hoveredCountryIso={hoverD?.properties.ISO_A3 ?? null}
      isFocusTransitioning={isFocusTransitioning}
      onQueryChange={setCountryQuery}
      onPlaceQueryChange={setPlaceQuery}
      onPlaceSearch={handlePlaceSearch}
      onPlaceFocus={focusOnPlace}
      onCountryHover={(country) => {
        if (isCountryInteractionDisabled) return;
        setHoverD(country);
      }}
      onCountryLeave={() => {
        if (isCountryInteractionDisabled) return;
        setHoverD(null);
      }}
      onCountryFocus={focusOnCountrySearchPreview}
      onMapZoomOutToGlobe={handleMapZoomOutToGlobe}
      zoomAltitude={zoomAltitude}
      mapCenter={viewCenter}
      selectedPlace={selectedPlace}
    />
  );
}
