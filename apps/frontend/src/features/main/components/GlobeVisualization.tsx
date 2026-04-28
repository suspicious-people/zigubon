"use client";

import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import type { GlobeMethods } from "react-globe.gl";
import {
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
  buildFallbackCountryIssue,
  createCountryLabelElement as buildCountryLabelElement,
  getCountryAreaScore,
  getPolygonCenter,
} from "@/features/main/components/globe.helpers";
import {
  getInteriorPointFromRing,
  getLabelPointAlongArc,
  getPrimaryRing,
  splitRingIntoArcs,
} from "@/features/main/components/globe.geometry";
import type {
  CountryIssueData,
  CountryFeature,
  GeoJsonData,
  GlobeController,
  IssueData,
  LabelData,
  PlaceSearchResult,
  SubIssueData,
} from "@/features/main/components/globe.types";
import { GlobeVisualizationView } from "@/features/main/components/GlobeVisualizationView";
import {
  calculateLngOffsetForRightPanel,
  getAngularDistanceDeg,
  getIssueRelationContext,
  getRelatedCountryCandidates,
  normalizeLongitude,
  type RelatedCountryInfo,
  type RenderPolygonFeature,
} from "@/features/main/components/globeVisualization.shared";
import { useGlobeFocusHandlers } from "@/features/main/components/useGlobeFocusHandlers";
import { useGlobeInteractiveLabelHover } from "@/features/main/components/useGlobeInteractiveLabelHover";
import { useGlobeLabels } from "@/features/main/components/useGlobeLabels";
import { useGlobePolygons } from "@/features/main/components/useGlobePolygons";
import { searchPlacesByText } from "@/features/main/place-search.api";
import { useUiStore } from "@/store/ui-store";

const DEFAULT_SUB_ISSUE_TEMPLATES: Array<{
  title: string;
  detail: (issueTitle: string, iso: string) => string;
}> = [
  {
    title: "?? ??",
    detail: (issueTitle, iso) =>
      `${iso}? "${issueTitle}"? ??? ?? ??? ???? ?????.`,
  },
  {
    title: "????",
    detail: (issueTitle, iso) =>
      `"${issueTitle}"? ${iso} ????????? ??? 1?/2? ????? ?????.`,
  },
  {
    title: "?? ??",
    detail: (issueTitle) =>
      `"${issueTitle}"? ??? ?? ?? ? ????? ??? ?????.`,
  },
  {
    title: "?? ? ??",
    detail: (issueTitle) =>
      `"${issueTitle}"? ?? ??? ?????? ??? ?? ??? ?????.`,
  },
  {
    title: "????",
    detail: (issueTitle) =>
      `"${issueTitle}"? ?? ??? ????? ?? ?? ??? ?????.`,
  },
  {
    title: "????",
    detail: (issueTitle) =>
      `"${issueTitle}"? ?? ?? ??? ?? ?? ???? ???? ?????.`,
  },
  {
    title: "?? ?????",
    detail: (issueTitle) =>
      `"${issueTitle}"? ?? ????? ??? ???????? ???? ??????.`,
  },
  {
    title: "??/?? ??",
    detail: (issueTitle) =>
      `"${issueTitle}" ?? ?????? ?? ??? ?? ??? ?????.`,
  },
  {
    title: "?? ??",
    detail: (issueTitle) =>
      `"${issueTitle}" ?? ??????????? ??? ??? ?????.`,
  },
  {
    title: "?? ????",
    detail: (issueTitle) =>
      `"${issueTitle}"? ???????? ????? ?????? ?????.`,
  },
];

function expandSubIssues(issue: IssueData, iso: string): SubIssueData[] {
  const existingByTitle = new Map(issue.subIssues.map((subIssue) => [subIssue.title, subIssue]));

  return DEFAULT_SUB_ISSUE_TEMPLATES.map((template, index) => {
    const existing = existingByTitle.get(template.title);
    return {
      id: existing?.id ?? `${issue.id}-sub-${index + 1}`,
      title: template.title,
      detail: existing?.detail ?? template.detail(issue.title, iso),
    };
  });
}

function normalizeCountryIssueData(
  countryIssueData: CountryIssueData,
  iso: string,
): CountryIssueData {
  return {
    ...countryIssueData,
    issues: countryIssueData.issues.map((issue) => ({
      ...issue,
      subIssues: expandSubIssues(issue, iso),
    })),
  };
}

type SubIssueViewMode = "zoom" | "drilldown" | null;

export default function GlobeVisualization({
  isLanding = false,
}: { isLanding?: boolean } = {}) {
  const ENABLE_KOREA_SEGMENTATION = false;
  const AUTO_ROTATE_BASE_ALTITUDE = 2.0;
  const AUTO_ROTATE_STOP_ALTITUDE = 0.6;
  const AUTO_ROTATE_BASE_SPEED = 0.4;
  const VISIBILITY_THRESHOLD_BUFFER = 0.01;
  const ISSUE_FOCUS_ALTITUDE_MIN = 0.25;
  const ISSUE_FOCUS_ALTITUDE_MAX = 0.48;
  const SUB_ISSUE_SPLIT_ZOOM_THRESHOLD = 0.45;
  const SUB_ISSUE_ZOOM_THRESHOLD = 0.16;
  const SUB_ISSUE_LIST_FOCUS_ALTITUDE = 0.32;
  const SUB_ISSUE_SPLIT_ZOOM_EPSILON = 0.001;
  const COUNTRY_CLICK_FOCUS_ALTITUDE = 0.44;
  const ISSUE_COLOR = "rgba(122, 190, 255, 0.56)";
  const ISSUE_ACTIVE_COLOR = "rgba(255, 242, 196, 0.9)";
  const SUB_ISSUE_COLOR = "rgba(52, 211, 235, 0.56)";
  const SUB_ISSUE_ACTIVE_COLOR = "rgba(143, 245, 255, 0.9)";
  const RELATED_COUNTRY_COLOR = "rgba(124, 217, 255, 0.58)";
  const HOVER_RELEASE_HOLD_MS = 120;

  const globeEl = useRef<GlobeMethods | undefined>(undefined);
  const globeStageRef = useRef<HTMLDivElement | null>(null);
  const relatedCountryCodesRef = useRef<Set<string>>(new Set());
  const focusTransitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const modalIssueFocusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const lastLayerClickAtRef = useRef(0);
  const isLabelButtonHoveringRef = useRef(false);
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
  const [subIssueViewMode, setSubIssueViewMode] =
    useState<SubIssueViewMode>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [zoomAltitude, setZoomAltitude] = useState(2.0);
  const [viewCenter, setViewCenter] = useState({ lat: 25, lng: 0 });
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
  } | null>(null);
  const [viewportSize, setViewportSize] = useState({
    width: 1920,
    height: 1080,
  });
  const rightPanel = useUiStore((state) => state.rightPanel);
  const pendingCountryFocus = useUiStore((state) => state.pendingCountryFocus);
  const pendingIssueFocus = useUiStore((state) => state.pendingIssueFocus);
  const clearPendingCountryFocus = useUiStore(
    (state) => state.clearPendingCountryFocus,
  );
  const clearPendingIssueFocus = useUiStore(
    (state) => state.clearPendingIssueFocus,
  );
  const setRightPanelCountry = useUiStore(
    (state) => state.setRightPanelCountry,
  );
  const setMapViewContext = useUiStore((state) => state.setMapViewContext);
  const openIssueRightPanel = useUiStore((state) => state.openIssueRightPanel);
  const openSubIssueRightPanel = useUiStore(
    (state) => state.openSubIssueRightPanel,
  );
  const closeRightPanel = useUiStore((state) => state.closeRightPanel);
  const isDesktopViewport = viewportSize.width >= 1024;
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
    [getAutoRotateSpeedByAltitude, isLanding, selectedSubIssueId],
  );
  const setLabelButtonHoverState = useCallback(
    (hovered: boolean) => {
      isLabelButtonHoveringRef.current = hovered;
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
  // GeoJSON ?°ì´??ë¡ë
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

        // ?¼ë²¨ ?°ì´???ì±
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

  // ì§êµ¬ë³¸ ì´ê¸° ?¤ì 
  useEffect(() => {
    if (!isLoaded) return;

    // next/dynamic?¼ë¡ ?¸í´ ref ? ë¹??useEffect ?´í???ë£?????ì¼ë¯ë¡?polling ?ì©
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

        // ?ë© ?ì´ì§??ê²½ì° ?¤í¬ë¡??ëê·??ì ??ì°¨ë¨ (?´ì¤ ?ì ?¥ì¹)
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
      if (modalIssueFocusTimerRef.current) {
        clearTimeout(modalIssueFocusTimerRef.current);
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
    setRightPanelCountry(selectedCountry?.properties.ISO_A3 ?? null);

    if (!selectedCountry) {
      setSelectedIssueId(null);
      setSelectedSubIssueId(null);
      setSubIssueViewMode(null);
    }
  }, [selectedCountry?.properties.ISO_A3, setRightPanelCountry]);

  useEffect(() => {
    setMapViewContext({
      selectedPlace,
      center: viewCenter,
      countryName: selectedCountry ? getLocalizedCountryName(selectedCountry) : null,
    });
  }, [
    getLocalizedCountryName,
    selectedCountry,
    selectedPlace,
    setMapViewContext,
    viewCenter,
  ]);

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
        setPlaceSearchError("ê²??ê²°ê³¼ê° ?ìµ?ë¤.");
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "?¥ì ê²??ì¤??¤ë¥ê° ë°ì?ìµ?ë¤.";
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
      setSubIssueViewMode(null);
      setHoverD(null);
      focusOnCoordinates(place.lat, place.lng, 0.34, 900);
    },
    [focusOnCoordinates],
  );
  const handleMapZoomOutToGlobe = useCallback(
    (center?: { lat: number; lng: number }) => {
      const fallbackCenter = selectedPlace
        ? { lat: selectedPlace.lat, lng: selectedPlace.lng }
        : viewCenter;
      const targetCenter = center ?? fallbackCenter;
      focusOnCoordinates(targetCenter.lat, targetCenter.lng, 0.3, 650);
    },
    [focusOnCoordinates, selectedPlace, viewCenter],
  );
  const getUiBiasedLng = useCallback(
    (lng: number, _altitude: number) => lng,
    [],
  );
  const getSubIssueBiasedLng = useCallback(
    (lat: number, lng: number, altitude: number) =>
      normalizeLongitude(lng - calculateLngOffsetForRightPanel(lat, altitude)),
    [],
  );
  const focusCountryTop10View = useCallback(
    (country: CountryFeature | null, duration = 760) => {
      if (!country) return;
      const targetLabel = labelData.find(
        (label) => label.iso === country.properties.ISO_A3,
      );
      const targetCenter =
        country.properties.ISO_A3 === "KOR"
          ? getInteriorPointFromRing(getPrimaryRing(country))
          : (targetLabel ?? getPolygonCenter(country));
      const targetAltitude = COUNTRY_CLICK_FOCUS_ALTITUDE;
      const targetLng = getUiBiasedLng(targetCenter.lng, targetAltitude);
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
  const visibleCountries = useMemo(() => {
    if (!countries.length) return [];

    const cameraDistance = Math.max(1.001, zoomAltitude + 1);
    const horizonAngleDeg = (Math.acos(1 / cameraDistance) * 180) / Math.PI;
    const visibleAngleDeg = Math.min(88, Math.max(26, horizonAngleDeg + 10));

    return countries.filter((country) => {
      const iso = country.properties.ISO_A3;
      const center = labelCenterByIso.get(iso) ?? getPolygonCenter(country);
      const angle = getAngularDistanceDeg(viewCenter, center);
      return angle <= visibleAngleDeg;
    });
  }, [countries, labelCenterByIso, viewCenter, zoomAltitude]);
  const countryNameByIso = useMemo(() => {
    const nameMap = new Map<string, string>();
    for (const country of countries) {
      nameMap.set(country.properties.ISO_A3, getLocalizedCountryName(country));
    }
    return nameMap;
  }, [countries, getLocalizedCountryName]);
  const countryIssueByIso = useMemo(() => {
    const issueMap = new Map<string, CountryIssueData>();
    for (const country of countries) {
      const iso = country.properties.ISO_A3;
      const countryName = countryNameByIso.get(iso) ?? country.properties.NAME;
      const baseCountryIssueData =
        COUNTRY_ISSUES[iso] ?? buildFallbackCountryIssue(countryName, iso);
      issueMap.set(
        iso,
        normalizeCountryIssueData(baseCountryIssueData, iso),
      );
    }
    return issueMap;
  }, [countries, countryNameByIso]);
  const countryTopIssueByIso = useMemo(() => {
    const topIssueMap = new Map<string, string>();
    for (const [iso, countryIssueData] of countryIssueByIso) {
      topIssueMap.set(
        iso,
        countryIssueData.issues[0]?.title ?? "?´ì ?ë³´ ?ì",
      );
    }
    return topIssueMap;
  }, [countryIssueByIso]);
  const selectedCountryIssue = useMemo(() => {
    if (!selectedCountry) return null;
    const iso = selectedCountry.properties.ISO_A3;
    return countryIssueByIso.get(iso) ?? null;
  }, [countryIssueByIso, selectedCountry]);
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
          description: `${name}?(?? ${selectedCountryName}??"${selectedIssue.title}" ?´ì? ?°ê²°?ë ${context} ?ë¦?ì ?¨ê» ê´ì°°í´????êµ???ë??`,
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
      return `${selectedIssue.title} ?´ì ?ì??"${selectedSubIssue.title}" ?µì¬? ${selectedSubIssue.detail}`;
    }
    return selectedIssue.summary;
  }, [selectedIssue, selectedSubIssue]);
  const panelBackgroundKnowledge = useMemo(() => {
    if (!selectedIssue) return "";
    const context = getIssueRelationContext(selectedIssue.title);
    if (selectedSubIssue) {
      return `"${selectedSubIssue.title}"ë¥??´í´?ë ¤ë©??ì ?´ì??"${selectedIssue.title}"??${context} êµ¬ì¡°ë¥?ë¨¼ì? ë´ì¼ ?©ë?? ?ì± ë³???ë, ì£¼ì êµ?? ë°ì, ê³µê¸Â·?ì ì§?ë? ?¨ê» ?ì¸?ë©´ ë§¥ë½??ë¹ ë¥´ê²??¡ì ???ìµ?ë¤.`;
    }
    return `"${selectedIssue.title}"?(?? ${context} ì¶ì???ì§ì´???´ì?ë?? ê¸ë¡ë² ?ì±, ì£¼ìêµ??ì¥ ? í¸, ?°ì ì²´ì¸ ë³?ë? ê°ì´ ë´ì¼ ë³?ì ?ì¸???í???´ì?????ìµ?ë¤.`;
  }, [selectedIssue, selectedSubIssue]);
  const panelPersonalizedImpact = useMemo(() => {
    if (!selectedIssue) return "";
    if (selectedSubIssue) {
      return `ê°ì¸ ê´?ì?ë "${selectedSubIssue.title}"ê° ?ë¹ ë¬¼ê?, ?¼ìë¦??ì ?? ?¬ì ë³?ì±??ì§ì  ?í¥??ì¤????ìµ?ë¤. ë³¸ì¸??ê´???°ìÂ·?ì°Â·ì§ë¬´? ?°ê²°???í¥?ë? ?°ì ?ìë¡??ê??ë ê²ì´ ì¢ìµ?ë¤.`;
    }
    return `"${selectedIssue.title}"??ê°ì¸?ê² ?íë¹? ì»¤ë¦¬??ê¸°í, ?ì° ê°ê²?ë³?ì¼ë¡?ì²´ê°?©ë?? ?¬ì©?ì ê´?¬ì¬(?°ì/?¬ì/?ë¹ ?¨í´)??ë§ì¶° ?í¥ ê²½ë¡ë¥?ë¶ë¦¬??ë³´ë©´ ?ì¬ê²°ì ???¬ìì§ë??`;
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
      const countryRange =
        COUNTRY_FOCUS_ALTITUDE_MAX - COUNTRY_FOCUS_ALTITUDE_MIN;
      if (countryRange <= 0) return ISSUE_FOCUS_ALTITUDE_MIN;

      const clampedCountryAltitude = Math.min(
        COUNTRY_FOCUS_ALTITUDE_MAX,
        Math.max(COUNTRY_FOCUS_ALTITUDE_MIN, countryAltitude),
      );
      const normalizedCountry =
        (clampedCountryAltitude - COUNTRY_FOCUS_ALTITUDE_MIN) / countryRange;
      const issueAltitude =
        ISSUE_FOCUS_ALTITUDE_MIN +
        normalizedCountry *
          (ISSUE_FOCUS_ALTITUDE_MAX - ISSUE_FOCUS_ALTITUDE_MIN);

      return Math.min(
        ISSUE_FOCUS_ALTITUDE_MAX,
        Math.max(ISSUE_FOCUS_ALTITUDE_MIN, issueAltitude),
      );
    },
    [ISSUE_FOCUS_ALTITUDE_MAX, ISSUE_FOCUS_ALTITUDE_MIN],
  );
  const selectedCountryIssueZoomThreshold = useMemo(() => {
    if (!selectedCountry) return COUNTRY_FOCUS_ALTITUDE;
    return (
      getCountryFocusAltitude(selectedCountry) + VISIBILITY_THRESHOLD_BUFFER
    );
  }, [VISIBILITY_THRESHOLD_BUFFER, getCountryFocusAltitude, selectedCountry]);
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
    zoomAltitude <=
      SUB_ISSUE_SPLIT_ZOOM_THRESHOLD + SUB_ISSUE_SPLIT_ZOOM_EPSILON;
  const isSubIssueZoomLevel =
    Boolean(selectedCountry) &&
    zoomAltitude <=
      SUB_ISSUE_ZOOM_THRESHOLD + SUB_ISSUE_SPLIT_ZOOM_EPSILON;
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

    if (isSubIssueZoomLevel) {
      if (subIssueViewMode !== "zoom") {
        setSubIssueViewMode("zoom");
      }
      return;
    }

    if (!selectedSubIssueId && subIssueViewMode === "zoom") {
      setSubIssueViewMode(null);
    }
  }, [
    isSubIssueZoomLevel,
    selectedCountry,
    selectedIssueId,
    selectedSubIssueId,
    subIssueViewMode,
  ]);
  const isKoreaSegmentationActive =
    ENABLE_KOREA_SEGMENTATION &&
    selectedCountry?.properties.ISO_A3 === "KOR" &&
    isCountryIssueVisible &&
    Boolean(selectedIssueId) &&
    !selectedSubIssueId;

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
  const {
    displayPolygons,
    getPolygonCapColor,
    getPolygonAltitude,
    handlePolygonHover,
  } = useGlobePolygons({
    colors: {
      defaultCountryColor: DEFAULT_COUNTRY_COLOR,
      hoverCountryColor: HOVER_COUNTRY_COLOR,
      selectedCountryColor: SELECTED_COUNTRY_COLOR,
      relatedCountryColor: RELATED_COUNTRY_COLOR,
      issueColor: ISSUE_COLOR,
      issueActiveColor: ISSUE_ACTIVE_COLOR,
      subIssueColor: SUB_ISSUE_COLOR,
      subIssueActiveColor: SUB_ISSUE_ACTIVE_COLOR,
    },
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
  });
  const { issueLabels, displayLabels } = useGlobeLabels({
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
    hideLabelsDuringTransition:
      Boolean(selectedSubIssueId) && isFocusTransitioning,
  });
  const renderCountryLabelElement = useCallback(
    (d: object) => buildCountryLabelElement(d as LabelData),
    [],
  );

  const {
    focusOnCountry: focusOnCountryBase,
    handleIssueSelect: handleIssueSelectBase,
    handleIssueDrillDown: handleIssueDrillDownBase,
    handleSubIssueSelect,
    handleCloseRightPanel: handleCloseRightPanelBase,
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
    getCountryFocusAltitude,
    countryClickFocusAltitude: COUNTRY_CLICK_FOCUS_ALTITUDE,
    subIssueZoomThreshold: SUB_ISSUE_ZOOM_THRESHOLD,
    subIssueListFocusAltitude: SUB_ISSUE_LIST_FOCUS_ALTITUDE,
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
  });
  const focusOnCountry = useCallback(
    (country: CountryFeature) => {
      setSubIssueViewMode(null);
      focusOnCountryBase(country);
    },
    [focusOnCountryBase],
  );
  const handleIssueSelect = useCallback(
    (issueId: string) => {
      setSubIssueViewMode(null);
      handleIssueSelectBase(issueId);
    },
    [handleIssueSelectBase],
  );
  const handleIssueDrillDown = useCallback(
    (issueId: string) => {
      setSubIssueViewMode("drilldown");
      handleIssueDrillDownBase(issueId);
    },
    [handleIssueDrillDownBase],
  );
  const handleCloseRightPanel = useCallback(() => {
    setSubIssueViewMode(null);
    handleCloseRightPanelBase();
  }, [handleCloseRightPanelBase]);
  const handlePolygonClick = useCallback(
    (d: object) => {
      const feature = d as RenderPolygonFeature;
      const layer = feature.properties.__layer ?? "country";
      if (layer !== "subIssue") {
        setSubIssueViewMode(null);
      }
      handlePolygonClickBase(d);
    },
    [handlePolygonClickBase],
  );
  const handleIssueSelectRef = useRef(handleIssueSelect);
  useEffect(() => {
    handleIssueSelectRef.current = handleIssueSelect;
  }, [handleIssueSelect]);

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

    focusOnCountry(targetCountry);
    setPendingModalIssueFocus({
      countryId: pendingIssueFocus.countryId,
      issueId: pendingIssueFocus.issueId,
    });
    clearPendingIssueFocus();
  }, [clearPendingIssueFocus, countries, focusOnCountry, pendingIssueFocus]);

  useEffect(() => {
    if (!pendingModalIssueFocus) return;
    if (
      selectedCountry?.properties.ISO_A3 !== pendingModalIssueFocus.countryId
    ) {
      return;
    }

    if (modalIssueFocusTimerRef.current) {
      clearTimeout(modalIssueFocusTimerRef.current);
    }

    modalIssueFocusTimerRef.current = setTimeout(() => {
      handleIssueSelectRef.current(pendingModalIssueFocus.issueId);
      setPendingModalIssueFocus(null);
      modalIssueFocusTimerRef.current = null;
    }, 760);
  }, [pendingModalIssueFocus, selectedCountry?.properties.ISO_A3]);

  const hoverLayer = hoverD?.properties.__layer ?? "country";
  const hoverCountryTopIssue = useMemo(() => {
    if (!hoverD || (hoverD.properties.__layer ?? "country") !== "country") {
      return null;
    }
    return countryTopIssueByIso.get(hoverD.properties.ISO_A3) ?? null;
  }, [countryTopIssueByIso, hoverD]);
  const hoverIssueTitle = useMemo(() => {
    if (!hoverD) return null;
    const issueId = hoverD.properties.__issueId;
    if (!issueId) return null;
    const hoveredCountryIssue =
      countryIssueByIso.get(hoverD.properties.ISO_A3) ?? null;
    if (!hoveredCountryIssue) return null;
    return (
      hoveredCountryIssue.issues.find((issue) => issue.id === issueId)?.title ??
      null
    );
  }, [countryIssueByIso, hoverD]);
  const hoverSubIssueTitle = useMemo(() => {
    if (!hoverD || !selectedIssue) return null;
    const subIssueId = hoverD.properties.__subIssueId;
    if (!subIssueId) return null;
    return (
      selectedIssue.subIssues.find((subIssue) => subIssue.id === subIssueId)
        ?.title ?? null
    );
  }, [hoverD, selectedIssue]);
  const hoverTitle = useMemo(() => {
    if (!hoverD) return "";
    if (hoverLayer === "issue") {
      return `?´ì: ${hoverIssueTitle ?? hoverD.properties.__issueId ?? ""}`;
    }
    if (hoverLayer === "subIssue") {
      return `?ë¸?´ì: ${hoverSubIssueTitle ?? hoverD.properties.__subIssueId ?? ""}`;
    }
    return getLocalizedCountryName(hoverD);
  }, [
    getLocalizedCountryName,
    hoverD,
    hoverIssueTitle,
    hoverLayer,
    hoverSubIssueTitle,
  ]);
  const hoverSubtitle =
    hoverLayer === "country"
      ? `ISO: ${hoverD?.properties.ISO_A3 ?? ""}`
      : "?´ë¦­ ???ë?/ë¶í  ?í";
  const isIssuePanelOpen = Boolean(
    selectedCountry && selectedCountryIssue && rightPanel.open,
  );
  const panelSelectedIssueId = rightPanel.issueId ?? selectedIssueId;
  const panelSelectedSubIssueId = rightPanel.subIssueId ?? selectedSubIssueId;
  const isDetailMode = Boolean(panelSelectedSubIssueId);
  const handleReturnToTop10 = useCallback(() => {
    setSubIssueViewMode(null);
    setSelectedSubIssueId(null);
    focusCountryTop10View(selectedCountry);
  }, [focusCountryTop10View, selectedCountry]);
  const handleBackFromDetail = useCallback(() => {
    handleReturnToTop10();
  }, [handleReturnToTop10]);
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
  const rightPanelWidthCss = "clamp(480px, 44vw, 760px)";
  const shouldReserveIssueLane = Boolean(
    !isLanding &&
      isDesktopViewport &&
      isIssuePanelOpen,
  );
  const shouldReserveSubIssueLane = Boolean(
    shouldReserveIssueLane &&
      panelSelectedSubIssueId,
  );
  const globeCanvasWidth = isLanding
    ? viewportSize.width
    : Math.round(viewportSize.width * 1.5);
  const centeredGlobeShiftPx = isLanding
    ? 0
    : Math.round((globeCanvasWidth - viewportSize.width) / 2);
  const issueGlobeShiftPx = Math.round(viewportSize.width * 0.6);
  const subIssueGlobeShiftPx = Math.round(viewportSize.width * 0.8);
  const totalGlobeShiftPx = shouldReserveSubIssueLane
    ? subIssueGlobeShiftPx
    : shouldReserveIssueLane
      ? issueGlobeShiftPx
      : centeredGlobeShiftPx;

  return (
    <GlobeVisualizationView
      isLanding={isLanding}
      hoverD={hoverD}
      hoverLayer={hoverLayer}
      hoverTitle={hoverTitle}
      hoverSubtitle={hoverSubtitle}
      hoverCountryTopIssue={hoverCountryTopIssue}
      globeStageRef={globeStageRef}
      globeCanvasWidth={globeCanvasWidth}
      totalGlobeShiftPx={totalGlobeShiftPx}
      isLoaded={isLoaded}
      viewportHeight={viewportSize.height}
      globeRef={globeEl}
      displayPolygons={displayPolygons}
      getPolygonCapColor={getPolygonCapColor}
      getPolygonAltitude={getPolygonAltitude}
      onPolygonHover={handlePolygonHover}
      onPolygonClick={handlePolygonClick}
      onGlobeBackgroundClick={handleGlobeBackgroundClick}
      onZoom={handleZoom}
      displayLabels={displayLabels}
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
      panelPersonalizedImpact={panelPersonalizedImpact}
      relatedCountries={relatedCountries}
      getLocalizedCountryName={getLocalizedCountryName}
      onCloseRightPanel={handleCloseRightPanel}
      onIssueSelect={handleIssueSelect}
      onIssueDrillDown={handleIssueDrillDown}
      onSubIssueSelect={handleSubIssueSelect}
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
      onCountryHover={(country) => setHoverD(country)}
      onCountryLeave={() => setHoverD(null)}
      onCountryFocus={focusOnCountry}
      onMapZoomOutToGlobe={handleMapZoomOutToGlobe}
      zoomAltitude={zoomAltitude}
      mapCenter={viewCenter}
      selectedPlace={selectedPlace}
    />
  );
}
