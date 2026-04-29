"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import dynamic from "next/dynamic";
import type { GlobeMethods } from "react-globe.gl";
import * as THREE from "three";
import { Button } from "@/components/ui/action/button";
import {
  GlobeBottomGuide,
  GlobeCountrySidebar,
  GlobeDateNavigator,
  GlobeHoverInfoCard,
  GlobeIssuePanelSection,
  GlobeZoomBadge,
} from "@/features/main/components/GlobeVisualizationPanels";
import { STAR_FIELD } from "@/features/main/components/globe.helpers";
import type {
  CountryFeature,
  CountryIssueData,
  CountryOutlinePath,
  IssueData,
  LabelData,
  PlaceSearchResult,
} from "@/features/main/components/globe.types";
import type {
  RelatedCountryInfo,
  RenderPolygonFeature,
} from "@/features/main/components/globeVisualization.shared";

const Globe = dynamic(() => import("react-globe.gl"), { ssr: false });
const AUTO_MAP_SWITCH_ALTITUDE = 0.25;
const MAP_ENTRY_ZOOM = 6;
const MAP_EXIT_TO_GLOBE_ZOOM = 6;
const MAP_LAYER_TYPE = "hybrid";
const GLOBE_DAY_TEXTURE_URL = "/textures/earth-topo-bathy-5400x2700.png";
const GLOBE_NIGHT_TEXTURE_URL = "/textures/earth-night-8192x4096.png";
const GLOBE_BUMP_TEXTURE_URL =
  "//unpkg.com/three-globe/example/img/earth-topology.png";
const GLOBE_BACKGROUND_URL =
  "//unpkg.com/three-globe/example/img/night-sky.png";
const SUN_SPRITE_URL = "/images/sun.png";
const SUN_DISTANCE_ALTITUDE = 22;
const SUN_LIGHT_DISTANCE_MULTIPLIER = 18;
const SUN_REFRESH_INTERVAL_MS = 60_000;
const TERMINATOR_SMOOTHNESS = 0.16;
const NIGHT_LIGHT_INTENSITY = 1.35;
const EARTH_SURFACE_SHININESS = 2;
const EARTH_SURFACE_SPECULAR_COLOR = "#0f141a";
const SUN_DIRECTIONAL_LIGHT_INTENSITY = 0.82 * Math.PI;

function getDayOfYearUtc(date: Date) {
  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 0);
  const currentDay = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  );
  return Math.floor((currentDay - startOfYear) / 86_400_000);
}

function normalizeLongitude(longitude: number) {
  return ((((longitude + 180) % 360) + 360) % 360) - 180;
}

function getSubsolarCoordinates(date: Date) {
  const dayOfYear = getDayOfYearUtc(date);
  const utcHours =
    date.getUTCHours() +
    date.getUTCMinutes() / 60 +
    date.getUTCSeconds() / 3_600 +
    date.getUTCMilliseconds() / 3_600_000;
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (utcHours - 12) / 24);
  const equationOfTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  const declination =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);
  const utcMinutes = utcHours * 60;

  return {
    lat: THREE.MathUtils.radToDeg(declination),
    lng: normalizeLongitude(180 - utcMinutes / 4 - equationOfTime / 4),
  };
}

function disposeSunGroup(group: THREE.Group) {
  const sunTexture = group.userData.sunTexture as THREE.Texture | undefined;
  const glowTexture = group.userData.glowTexture as THREE.Texture | undefined;
  if (sunTexture) {
    sunTexture.dispose();
  }
  if (glowTexture) {
    glowTexture.dispose();
  }

  group.traverse((object: THREE.Object3D) => {
    if (!(object instanceof THREE.Sprite)) return;
    object.material.dispose();
  });
}

function createSunGlowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;

  const context = canvas.getContext("2d");
  if (!context) return null;

  const center = canvas.width / 2;
  const radius = canvas.width / 2;

  const radialGradient = context.createRadialGradient(
    center,
    center,
    0,
    center,
    center,
    radius,
  );
  radialGradient.addColorStop(0, "rgba(255, 248, 220, 0.95)");
  radialGradient.addColorStop(0.1, "rgba(255, 239, 192, 0.9)");
  radialGradient.addColorStop(0.22, "rgba(255, 204, 120, 0.62)");
  radialGradient.addColorStop(0.42, "rgba(255, 164, 72, 0.28)");
  radialGradient.addColorStop(0.68, "rgba(255, 126, 38, 0.11)");
  radialGradient.addColorStop(1, "rgba(255, 112, 24, 0)");
  context.fillStyle = radialGradient;
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.save();
  context.translate(center, center);
  context.globalCompositeOperation = "lighter";

  for (let index = 0; index < 12; index += 1) {
    context.rotate(Math.PI / 12);
    const beamGradient = context.createLinearGradient(0, -radius, 0, radius);
    beamGradient.addColorStop(0, "rgba(255, 210, 120, 0)");
    beamGradient.addColorStop(0.46, "rgba(255, 210, 120, 0)");
    beamGradient.addColorStop(0.5, "rgba(255, 233, 176, 0.32)");
    beamGradient.addColorStop(0.54, "rgba(255, 210, 120, 0)");
    beamGradient.addColorStop(1, "rgba(255, 210, 120, 0)");
    context.fillStyle = beamGradient;
    context.fillRect(-7, -radius, 14, radius * 2);
  }

  context.restore();

  return new THREE.CanvasTexture(canvas);
}

type GoogleMapCenter = {
  lat: number;
  lng: number;
};

type GoogleLatLng = {
  lat: () => number;
  lng: () => number;
};

type GoogleMapsEventListener = {
  remove: () => void;
};

type GoogleMapOptions = {
  center: GoogleMapCenter;
  zoom: number;
  mapTypeId: "roadmap" | "satellite" | "hybrid";
  fullscreenControl: boolean;
  mapTypeControl: boolean;
  streetViewControl: boolean;
  gestureHandling: "greedy";
  zoomControl: boolean;
};

type GoogleMapInstance = {
  setCenter: (center: GoogleMapCenter) => void;
  setZoom: (zoom: number) => void;
  setMapTypeId: (mapTypeId: "roadmap" | "satellite" | "hybrid") => void;
  getZoom: () => number | undefined;
  getCenter: () => GoogleLatLng | undefined;
  addListener: (
    eventName: "zoom_changed",
    handler: () => void,
  ) => GoogleMapsEventListener;
};

type GoogleMapConstructor = new (
  element: HTMLElement,
  options: GoogleMapOptions,
) => GoogleMapInstance;

type GoogleMapMarkerLike = {
  setMap?: (map: null) => void;
  map?: GoogleMapInstance | null;
};

type GoogleMapMarkerConstructor = new (options: {
  map: GoogleMapInstance;
  position: GoogleMapCenter;
  title: string;
}) => GoogleMapMarkerLike;

type GoogleMapLibrary = {
  Map?: GoogleMapConstructor;
};

type GoogleMarkerLibrary = {
  Marker?: GoogleMapMarkerConstructor;
  AdvancedMarkerElement?: new (options: {
    map: GoogleMapInstance;
    position: GoogleMapCenter;
    title?: string;
  }) => GoogleMapMarkerLike;
};

type GoogleMapsNamespace = {
  maps: {
    Map?: GoogleMapConstructor;
    Marker?: GoogleMapMarkerConstructor;
    importLibrary?: (
      library: "maps" | "marker",
    ) => Promise<GoogleMapLibrary | GoogleMarkerLibrary>;
  };
};

declare global {
  interface Window {
    google?: GoogleMapsNamespace;
  }
}

type GlobeVisualizationViewProps = {
  isLanding: boolean;
  hoverD: RenderPolygonFeature | null;
  hoverLayer: "country" | "issue" | "subIssue";
  hoverTitle: string;
  hoverSubtitle: string;
  hoverCountryTopIssue: string | null;
  globeStageRef: MutableRefObject<HTMLDivElement | null>;
  globeCanvasWidth: number;
  totalGlobeShiftPx: number;
  isLoaded: boolean;
  viewportHeight: number;
  globeRef: MutableRefObject<GlobeMethods | undefined>;
  displayPolygons: RenderPolygonFeature[];
  getPolygonCapColor: (d: object) => string;
  getPolygonSideColor: (d: object) => string;
  getPolygonStrokeColor: (d: object) => string;
  getPolygonAltitude: (d: object) => number;
  countryOutlinePaths: CountryOutlinePath[];
  getCountryOutlinePathColor: (d: object) => string;
  getCountryOutlinePathStroke: (d: object) => number;
  pathTransitionDuration: number;
  onPolygonHover: (d: object | null) => void;
  onPolygonClick: (d: object) => void;
  onGlobeBackgroundClick: () => void;
  onZoom: (pov: { lat: number; lng: number; altitude: number }) => void;
  displayLabels: LabelData[];
  renderCountryLabelElement: (d: object) => HTMLDivElement;
  selectedPlace: PlaceSearchResult | null;
  isIssuePanelOpen: boolean;
  selectedCountry: CountryFeature | null;
  selectedCountryIssue: CountryIssueData | null;
  selectedIssue: IssueData | null;
  panelSelectedIssueId: string | null;
  panelSelectedSubIssueId: string | null;
  rightPanelWidthCss: string;
  panelIssueSummary: string;
  panelBackgroundKnowledge: string;
  panelPersonalizedImpact: string;
  relatedCountries: RelatedCountryInfo[];
  getLocalizedCountryName: (country: CountryFeature) => string;
  onCloseRightPanel: () => void;
  onIssueSelect: (issueId: string) => void;
  onIssueDrillDown: (issueId: string) => void;
  onSubIssueSelect: (subIssueId: string) => void;
  onBackFromDetail: () => void;
  onReturnToTop10: () => void;
  isDetailMode: boolean;
  isSubIssueZoomLevel: boolean;
  subIssueViewMode: "zoom" | "drilldown" | null;
  countryQuery: string;
  filteredCountries: CountryFeature[];
  placeQuery: string;
  placeResults: PlaceSearchResult[];
  selectedPlaceId: string | null;
  isPlaceSearching: boolean;
  placeSearchError: string | null;
  selectedCountryIso: string | null;
  hoveredCountryIso: string | null;
  isFocusTransitioning: boolean;
  onQueryChange: (query: string) => void;
  onPlaceQueryChange: (query: string) => void;
  onPlaceSearch: () => void;
  onPlaceFocus: (place: PlaceSearchResult) => void;
  onCountryHover: (country: CountryFeature) => void;
  onCountryLeave: () => void;
  onCountryFocus: (country: CountryFeature) => void;
  onMapZoomOutToGlobe: (center?: { lat: number; lng: number }) => void;
  zoomAltitude: number;
  mapCenter: { lat: number; lng: number };
};

export function GlobeVisualizationView({
  isLanding,
  hoverD,
  hoverLayer,
  hoverTitle,
  hoverSubtitle,
  hoverCountryTopIssue,
  globeStageRef,
  globeCanvasWidth,
  totalGlobeShiftPx,
  isLoaded,
  viewportHeight,
  globeRef,
  displayPolygons,
  getPolygonCapColor,
  getPolygonSideColor,
  getPolygonStrokeColor,
  getPolygonAltitude,
  countryOutlinePaths,
  getCountryOutlinePathColor,
  getCountryOutlinePathStroke,
  pathTransitionDuration,
  onPolygonHover,
  onPolygonClick,
  onGlobeBackgroundClick,
  onZoom,
  displayLabels,
  renderCountryLabelElement,
  isIssuePanelOpen,
  selectedCountry,
  selectedCountryIssue,
  selectedIssue,
  panelSelectedIssueId,
  panelSelectedSubIssueId,
  rightPanelWidthCss,
  panelIssueSummary,
  panelBackgroundKnowledge,
  panelPersonalizedImpact,
  relatedCountries,
  getLocalizedCountryName,
  onCloseRightPanel,
  onIssueSelect,
  onIssueDrillDown,
  onSubIssueSelect,
  onBackFromDetail,
  onReturnToTop10,
  isDetailMode,
  isSubIssueZoomLevel,
  subIssueViewMode,
  countryQuery,
  filteredCountries,
  placeQuery,
  placeResults,
  selectedPlaceId,
  isPlaceSearching,
  placeSearchError,
  selectedCountryIso,
  hoveredCountryIso,
  isFocusTransitioning,
  onQueryChange,
  onPlaceQueryChange,
  onPlaceSearch,
  onPlaceFocus,
  onCountryHover,
  onCountryLeave,
  onCountryFocus,
  onMapZoomOutToGlobe,
  zoomAltitude,
  mapCenter,
  selectedPlace,
}: GlobeVisualizationViewProps) {
  const [isMapView, setIsMapView] = useState(false);
  const [isGlobeReady, setIsGlobeReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [mapZoom, setMapZoom] = useState<number | null>(null);
  const [selectedDate, setSelectedDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  });
  const [liveClock, setLiveClock] = useState(() => new Date());
  const canShowMapView = !isLanding;
  const canUseMapView =
    canShowMapView && Boolean(selectedPlace) && !selectedCountry;
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const googleMapRef = useRef<GoogleMapInstance | null>(null);
  const googleMarkerRef = useRef<GoogleMapMarkerLike | null>(null);
  const mapConstructorRef = useRef<GoogleMapConstructor | null>(null);
  const markerConstructorRef = useRef<GoogleMapMarkerConstructor | null>(null);
  const zoomListenerRef = useRef<GoogleMapsEventListener | null>(null);
  const isMapViewRef = useRef(false);
  const onMapZoomOutToGlobeRef = useRef(onMapZoomOutToGlobe);
  const mapCenterRef = useRef(mapCenter);
  const selectedPlaceRef = useRef(selectedPlace);
  const solarTimeRef = useRef(new Date());
  const globeShaderRef = useRef<THREE.Shader | null>(null);
  const nightTextureRef = useRef<THREE.Texture | null>(null);
  const sunGroupRef = useRef<THREE.Group | null>(null);
  const directionalLightRef = useRef<THREE.DirectionalLight | null>(null);
  const sunDirectionRef = useRef(new THREE.Vector3(1, 0, 0));
  const mapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const solarTime = useMemo(() => {
    const next = new Date(selectedDate);
    next.setHours(
      liveClock.getHours(),
      liveClock.getMinutes(),
      liveClock.getSeconds(),
      liveClock.getMilliseconds(),
    );
    return next;
  }, [liveClock, selectedDate]);
  const globeMaterial = useMemo(() => {
    const material = new THREE.MeshPhongMaterial({
      color: new THREE.Color("#ffffff"),
      shininess: EARTH_SURFACE_SHININESS,
      specular: new THREE.Color(EARTH_SURFACE_SPECULAR_COLOR),
      bumpScale: 7,
    });

    material.customProgramCacheKey = () => "earth-day-night-mix-v1";
    material.onBeforeCompile = (shader: THREE.Shader) => {
      globeShaderRef.current = shader;
      shader.uniforms.nightTexture = { value: nightTextureRef.current };
      shader.uniforms.sunDirection = { value: sunDirectionRef.current };
      shader.uniforms.terminatorSmoothness = {
        value: TERMINATOR_SMOOTHNESS,
      };
      shader.uniforms.nightLightIntensity = {
        value: NIGHT_LIGHT_INTENSITY,
      };

      shader.vertexShader = `
        varying vec2 vGlobeUv;
        varying vec3 vWorldNormal;
      ${shader.vertexShader}`.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vGlobeUv = uv;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);`,
      );

      shader.fragmentShader = `
        uniform sampler2D nightTexture;
        uniform vec3 sunDirection;
        uniform float terminatorSmoothness;
        uniform float nightLightIntensity;
        varying vec2 vGlobeUv;
        varying vec3 vWorldNormal;
      ${shader.fragmentShader}`
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
          float sunFacing = dot(normalize(vWorldNormal), normalize(sunDirection));
          float dayMix = smoothstep(
            -terminatorSmoothness,
            terminatorSmoothness,
            sunFacing
          );
          diffuseColor.rgb *= mix(0.12, 1.0, dayMix);`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          vec3 nightLights = texture2D(nightTexture, vGlobeUv).rgb;
          totalEmissiveRadiance += nightLights * (1.0 - dayMix) * nightLightIntensity;`,
        );
    };

    return material;
  }, []);
  const clearMapMarker = useCallback(() => {
    const marker = googleMarkerRef.current;
    if (!marker) return;
    if (typeof marker.setMap === "function") {
      marker.setMap(null);
    } else if ("map" in marker) {
      marker.map = null;
    }
    googleMarkerRef.current = null;
  }, []);

  const setMapMarker = useCallback(
    (map: GoogleMapInstance, center: GoogleMapCenter, title: string) => {
      const MarkerCtor = markerConstructorRef.current;
      if (!MarkerCtor) return;
      clearMapMarker();
      try {
        googleMarkerRef.current = new MarkerCtor({
          map,
          position: center,
          title,
        });
      } catch {
        googleMarkerRef.current = null;
      }
    },
    [clearMapMarker],
  );

  const ensureGoogleMapConstructors = useCallback(async () => {
    const mapsApi = window.google?.maps;
    if (!mapsApi) return false;

    if (typeof mapsApi.importLibrary === "function") {
      const mapLibrary = (await mapsApi.importLibrary(
        "maps",
      )) as GoogleMapLibrary;
      if (typeof mapLibrary.Map === "function") {
        mapConstructorRef.current = mapLibrary.Map;
      }
      const markerLibrary = (await mapsApi.importLibrary(
        "marker",
      )) as GoogleMarkerLibrary;
      if (typeof markerLibrary.Marker === "function") {
        markerConstructorRef.current = markerLibrary.Marker;
      } else if (typeof markerLibrary.AdvancedMarkerElement === "function") {
        markerConstructorRef.current =
          markerLibrary.AdvancedMarkerElement as unknown as GoogleMapMarkerConstructor;
      }
    }

    if (!mapConstructorRef.current && typeof mapsApi.Map === "function") {
      mapConstructorRef.current = mapsApi.Map;
    }
    if (!markerConstructorRef.current && typeof mapsApi.Marker === "function") {
      markerConstructorRef.current = mapsApi.Marker;
    }

    return Boolean(mapConstructorRef.current);
  }, []);

  useEffect(() => {
    if (!canShowMapView) {
      setIsMapView(false);
      setMapError(null);
      setMapZoom(null);
      return;
    }
    if (!selectedPlace || selectedCountry) {
      setIsMapView(false);
      setMapError(null);
      setMapZoom(null);
      return;
    }
    if (zoomAltitude <= AUTO_MAP_SWITCH_ALTITUDE) {
      setIsMapView(true);
    }
  }, [canShowMapView, selectedCountry, selectedPlace, zoomAltitude]);

  useEffect(() => {
    isMapViewRef.current = isMapView;
  }, [isMapView]);

  useEffect(() => {
    onMapZoomOutToGlobeRef.current = onMapZoomOutToGlobe;
  }, [onMapZoomOutToGlobe]);

  useEffect(() => {
    mapCenterRef.current = mapCenter;
  }, [mapCenter]);

  useEffect(() => {
    selectedPlaceRef.current = selectedPlace;
  }, [selectedPlace]);

  useEffect(() => {
    solarTimeRef.current = solarTime;
  }, [solarTime]);

  useEffect(() => {
    const refreshClock = () => setLiveClock(new Date());
    refreshClock();
    const intervalId = window.setInterval(
      refreshClock,
      SUN_REFRESH_INTERVAL_MS,
    );

    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    return () => {
      globeMaterial.dispose();
    };
  }, [globeMaterial]);

  useEffect(() => {
    if (!canUseMapView || !isLoaded || typeof window === "undefined") return;
    if (!mapsApiKey) {
      setMapError(
        "NEXT_PUBLIC_GOOGLE_MAPS_API_KEY가 없어 2D 지도를 불러올 수 없습니다.",
      );
      return;
    }
    setMapError(null);

    let cancelled = false;
    const initializeMap = async (attempt = 0) => {
      if (cancelled || !mapContainerRef.current || !window.google?.maps) {
        return;
      }
      const constructorsReady = await ensureGoogleMapConstructors();
      if (cancelled) return;
      if (!constructorsReady || !mapContainerRef.current) {
        if (attempt < 50) {
          window.setTimeout(() => {
            void initializeMap(attempt + 1);
          }, 100);
        } else {
          setMapError(
            "Google Maps 초기화가 지연되고 있습니다. 새로고침 후 다시 시도해 주세요.",
          );
        }
        return;
      }

      const MapCtor = mapConstructorRef.current;
      if (!MapCtor) {
        if (attempt < 50) {
          window.setTimeout(() => {
            void initializeMap(attempt + 1);
          }, 100);
        }
        return;
      }
      if (googleMapRef.current) return;

      const currentSelectedPlace = selectedPlaceRef.current;
      const currentMapCenter = mapCenterRef.current;
      const center = currentSelectedPlace
        ? { lat: currentSelectedPlace.lat, lng: currentSelectedPlace.lng }
        : currentMapCenter;

      googleMapRef.current = new MapCtor(mapContainerRef.current, {
        center,
        zoom: MAP_ENTRY_ZOOM,
        mapTypeId: MAP_LAYER_TYPE,
        fullscreenControl: false,
        mapTypeControl: false,
        streetViewControl: false,
        gestureHandling: "greedy",
        zoomControl: true,
      });

      if (zoomListenerRef.current) {
        zoomListenerRef.current.remove();
      }
      zoomListenerRef.current = googleMapRef.current.addListener(
        "zoom_changed",
        () => {
          const zoom = googleMapRef.current?.getZoom() ?? 0;
          setMapZoom((previousZoom) =>
            previousZoom === zoom ? previousZoom : zoom,
          );
          if (isMapViewRef.current && zoom < MAP_EXIT_TO_GLOBE_ZOOM) {
            const mapCurrentCenter = googleMapRef.current?.getCenter();
            setIsMapView(false);
            if (mapCurrentCenter) {
              onMapZoomOutToGlobeRef.current({
                lat: mapCurrentCenter.lat(),
                lng: mapCurrentCenter.lng(),
              });
            } else {
              onMapZoomOutToGlobeRef.current();
            }
          }
        },
      );

      if (currentSelectedPlace) {
        setMapMarker(googleMapRef.current, center, currentSelectedPlace.name);
      } else {
        clearMapMarker();
      }
    };

    const waitForGoogleMapsAndInit = (attempt = 0) => {
      if (cancelled) return;
      if (window.google?.maps) {
        void initializeMap();
        return;
      }
      if (attempt >= 50) {
        setMapError(
          "Google Maps 스크립트가 준비되지 않았습니다. 새로고침 후 다시 시도해 주세요.",
        );
        return;
      }
      window.setTimeout(() => {
        waitForGoogleMapsAndInit(attempt + 1);
      }, 100);
    };

    const loadScriptAndInit = () => {
      if (window.google?.maps) {
        void initializeMap();
        return;
      }

      const scriptId = "google-maps-js-sdk";
      const existingScript = document.getElementById(
        scriptId,
      ) as HTMLScriptElement | null;
      if (existingScript) {
        waitForGoogleMapsAndInit();
        return;
      }

      const script = document.createElement("script");
      script.id = scriptId;
      script.async = true;
      script.defer = true;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${mapsApiKey}&v=weekly&loading=async`;
      script.onload = () => {
        waitForGoogleMapsAndInit();
      };
      script.onerror = () =>
        setMapError("Google Maps 스크립트를 불러오지 못했습니다.");
      document.head.appendChild(script);
    };

    loadScriptAndInit();

    return () => {
      cancelled = true;
      if (zoomListenerRef.current) {
        zoomListenerRef.current.remove();
        zoomListenerRef.current = null;
      }
    };
  }, [canUseMapView, ensureGoogleMapConstructors, isLoaded, mapsApiKey]);

  useEffect(() => {
    const map = googleMapRef.current;
    if (!map) return;
    const center = selectedPlace
      ? { lat: selectedPlace.lat, lng: selectedPlace.lng }
      : mapCenter;
    map.setCenter(center);

    if (!selectedPlace) {
      clearMapMarker();
      return;
    }
    setMapMarker(map, center, selectedPlace.name);
  }, [clearMapMarker, mapCenter, selectedPlace, setMapMarker]);

  useEffect(() => {
    if (!isMapView) return;
    const map = googleMapRef.current;
    if (!map) return;
    const center = selectedPlace
      ? { lat: selectedPlace.lat, lng: selectedPlace.lng }
      : mapCenter;
    map.setCenter(center);
    map.setZoom(MAP_ENTRY_ZOOM);
    const zoom = map.getZoom() ?? MAP_ENTRY_ZOOM;
    setMapZoom((previousZoom) => (previousZoom === zoom ? previousZoom : zoom));
  }, [isMapView]);

  const syncSunState = useCallback(
    (currentDate: Date) => {
      if (!isGlobeReady || !globeRef.current) return;

      const globe = globeRef.current;
      const globeRadius = globe.getGlobeRadius();
      const { lat, lng } = getSubsolarCoordinates(currentDate);
      const sunPosition = globe.getCoords(lat, lng, SUN_DISTANCE_ALTITUDE);

      sunDirectionRef.current
        .set(sunPosition.x, sunPosition.y, sunPosition.z)
        .normalize();

      if (globeShaderRef.current) {
        (
          globeShaderRef.current.uniforms.sunDirection.value as THREE.Vector3
        ).copy(sunDirectionRef.current);
      }

      if (sunGroupRef.current) {
        sunGroupRef.current.position.set(
          sunPosition.x,
          sunPosition.y,
          sunPosition.z,
        );
      }

      if (directionalLightRef.current) {
        directionalLightRef.current.position
          .copy(sunDirectionRef.current)
          .multiplyScalar(globeRadius * SUN_LIGHT_DISTANCE_MULTIPLIER);
      }
    },
    [globeRef, isGlobeReady],
  );

  useEffect(() => {
    if (!isGlobeReady || !globeRef.current) return;

    const globe = globeRef.current;
    const ambientLight = new THREE.AmbientLight(0x7f8ea4, 0.12 * Math.PI);
    const directionalLight = new THREE.DirectionalLight(
      0xfff7df,
      SUN_DIRECTIONAL_LIGHT_INTENSITY,
    );

    directionalLightRef.current = directionalLight;
    globe.lights([ambientLight, directionalLight]);
    syncSunState(solarTimeRef.current);

    let isDisposed = false;
    const textureLoader = new THREE.TextureLoader();

    void textureLoader
      .loadAsync(GLOBE_NIGHT_TEXTURE_URL)
      .then((nightTexture) => {
        if (isDisposed) {
          nightTexture.dispose();
          return;
        }

        nightTexture.colorSpace = THREE.SRGBColorSpace;
        nightTexture.anisotropy = globe
          .renderer()
          .capabilities.getMaxAnisotropy();
        nightTexture.needsUpdate = true;
        nightTextureRef.current = nightTexture;

        if (globeShaderRef.current) {
          globeShaderRef.current.uniforms.nightTexture.value = nightTexture;
        }
      })
      .catch(() => {
        // TIFF or oversized textures should not prevent the globe from rendering.
      });

    void textureLoader
      .loadAsync(SUN_SPRITE_URL)
      .then((sunTexture) => {
        if (isDisposed) {
          sunTexture.dispose();
          return;
        }

        sunTexture.colorSpace = THREE.SRGBColorSpace;
        const glowTexture = createSunGlowTexture();

        const globeRadius = globe.getGlobeRadius();
        const sunGroup = new THREE.Group();
        sunGroup.userData.sunTexture = sunTexture;
        sunGroup.userData.glowTexture = glowTexture;

        const outerGlow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTexture ?? sunTexture,
            color: new THREE.Color("#ffae3d"),
            transparent: true,
            opacity: 0.26,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        outerGlow.scale.set(globeRadius * 2.9, globeRadius * 2.9, 1);
        outerGlow.raycast = () => {};

        const innerGlow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTexture ?? sunTexture,
            color: new THREE.Color("#ffd978"),
            transparent: true,
            opacity: 0.38,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        innerGlow.scale.set(globeRadius * 1.46, globeRadius * 1.46, 1);
        innerGlow.raycast = () => {};

        const core = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: sunTexture,
            color: new THREE.Color("#fff9ee"),
            transparent: true,
            opacity: 0.98,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        core.scale.set(globeRadius * 0.68, globeRadius * 0.68, 1);
        core.raycast = () => {};

        sunGroup.add(outerGlow);
        sunGroup.add(innerGlow);
        sunGroup.add(core);
        globe.scene().add(sunGroup);
        sunGroupRef.current = sunGroup;
        syncSunState(solarTimeRef.current);
      })
      .catch(() => {
        // The sun is decorative and should fail silently if its sprite is unavailable.
      });

    return () => {
      isDisposed = true;
      globeShaderRef.current = null;
      directionalLightRef.current = null;

      if (sunGroupRef.current) {
        globe.scene().remove(sunGroupRef.current);
        disposeSunGroup(sunGroupRef.current);
        sunGroupRef.current = null;
      }

      if (nightTextureRef.current) {
        nightTextureRef.current.dispose();
        nightTextureRef.current = null;
      }
    };
  }, [globeRef, isGlobeReady, syncSunState]);

  useEffect(() => {
    syncSunState(solarTime);
  }, [solarTime, syncSunState]);

  return (
    <div
      className={`relative w-full ${isLanding ? "h-full bg-transparent" : "h-screen bg-background"} overflow-hidden`}
    >
      {!isLanding && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(ellipse at center, #1a2535 0%, #0a0f18 100%)",
          }}
        />
      )}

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

      <GlobeHoverInfoCard
        visible={!isLanding && Boolean(hoverD)}
        kind={hoverLayer}
        title={hoverTitle}
        subtitle={hoverSubtitle}
        topIssue={hoverLayer === "country" ? hoverCountryTopIssue : null}
      />
      <GlobeDateNavigator
        visible={!isLanding}
        date={selectedDate}
        isSubdued={isIssuePanelOpen || zoomAltitude < 0.8}
        onDateChange={setSelectedDate}
      />
      {canUseMapView && (
        <div className="absolute top-24 lg:top-28 right-4 z-30 rounded-xl border border-border bg-card/80 px-3 py-2 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsMapView((prev) => !prev)}
              className="h-8 px-2.5 text-xs"
            >
              {isMapView ? "3D 지구본 보기" : "2D 지도 보기"}
            </Button>
            <span className="text-[11px] text-muted-foreground">
              확대 시 자동 전환
            </span>
          </div>
        </div>
      )}

      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <div
          ref={globeStageRef}
          className="relative h-full pointer-events-auto"
          style={{
            width: `${globeCanvasWidth}px`,
            willChange: "transform",
            transition: "transform 0.85s cubic-bezier(0.22, 1, 0.36, 1)",
            transform: isLanding
              ? "translateY(45vh)"
              : `translate3d(-${totalGlobeShiftPx}px, 0, 0)`,
          }}
        >
          {!isLoaded && (
            <div className="text-foreground text-lg animate-pulse">
              Loading...
            </div>
          )}
          {isLoaded && (
            <div
              className="absolute inset-0"
              style={{
                opacity: isMapView ? 0 : 1,
                pointerEvents: isMapView ? "none" : "auto",
                transition: "opacity 220ms ease",
              }}
            >
              <Globe
                width={globeCanvasWidth}
                height={viewportHeight}
                ref={globeRef}
                globeImageUrl={GLOBE_DAY_TEXTURE_URL}
                bumpImageUrl={GLOBE_BUMP_TEXTURE_URL}
                globeMaterial={globeMaterial}
                onGlobeReady={() => setIsGlobeReady(true)}
                backgroundImageUrl={
                  isLanding ? undefined : GLOBE_BACKGROUND_URL
                }
                backgroundColor="rgba(0,0,0,0)"
                polygonsData={displayPolygons}
                polygonCapColor={getPolygonCapColor}
                polygonSideColor={getPolygonSideColor}
                polygonStrokeColor={getPolygonStrokeColor}
                polygonAltitude={getPolygonAltitude}
                onPolygonHover={onPolygonHover}
                onPolygonClick={onPolygonClick}
                onGlobeClick={onGlobeBackgroundClick}
                onZoom={onZoom}
                polygonsTransitionDuration={520}
                pathsData={countryOutlinePaths}
                pathPoints={(path) => (path as CountryOutlinePath).points}
                pathColor={getCountryOutlinePathColor}
                pathStroke={getCountryOutlinePathStroke}
                pathPointAlt={0.009}
                pathResolution={1}
                pathDashLength={1}
                pathDashGap={0}
                pathTransitionDuration={pathTransitionDuration}
                htmlElementsData={displayLabels}
                htmlLat={(d) => (d as LabelData).lat}
                htmlLng={(d) => (d as LabelData).lng}
                htmlAltitude={() => 0.02}
                htmlElement={renderCountryLabelElement}
                pointsData={selectedPlace ? [selectedPlace] : []}
                pointLat={(d) => (d as PlaceSearchResult).lat}
                pointLng={(d) => (d as PlaceSearchResult).lng}
                pointAltitude={0.03}
                pointRadius={0.36}
                pointColor={() => "#ffcd4d"}
                labelsData={selectedPlace ? [selectedPlace] : []}
                labelLat={(d) => (d as PlaceSearchResult).lat}
                labelLng={(d) => (d as PlaceSearchResult).lng}
                labelAltitude={0.06}
                labelText={(d) => (d as PlaceSearchResult).name}
                labelSize={1.1}
                labelResolution={3}
                labelColor={() => "#ffe9a8"}
                labelDotRadius={0.34}
                atmosphereColor="#6fa8dc"
                atmosphereAltitude={0.2}
              />
            </div>
          )}
          {isLoaded && (
            <div
              className="absolute inset-0 bg-background"
              style={{
                opacity: isMapView ? 1 : 0,
                pointerEvents: isMapView ? "auto" : "none",
                transition: "opacity 220ms ease",
              }}
            >
              <div ref={mapContainerRef} className="h-full w-full" />
              {mapError && isMapView && (
                <div className="absolute inset-x-4 bottom-4 rounded-md border border-rose-300/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-100 backdrop-blur-md">
                  {mapError}
                </div>
              )}
              <div className="pointer-events-none absolute left-4 top-4 rounded-md border border-border bg-card/80 px-3 py-2 backdrop-blur-md">
                <p className="text-xs font-semibold text-foreground">
                  {selectedPlace?.name ?? "현재 지구본 중심"}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {selectedPlace?.address ??
                    `lat ${mapCenter.lat.toFixed(4)} / lng ${mapCenter.lng.toFixed(4)}`}
                </p>
                {mapZoom !== null && (
                  <p className="mt-1 text-[11px] text-foreground/85">
                    zoom {mapZoom.toFixed(1)}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <GlobeIssuePanelSection
        isVisible={!isLanding && isIssuePanelOpen}
        selectedCountry={selectedCountry}
        selectedCountryIssue={selectedCountryIssue}
        selectedIssue={selectedIssue}
        panelSelectedIssueId={panelSelectedIssueId}
        panelSelectedSubIssueId={panelSelectedSubIssueId}
        rightPanelWidthCss={rightPanelWidthCss}
        issueSummary={panelIssueSummary}
        backgroundKnowledge={panelBackgroundKnowledge}
        personalizedImpact={panelPersonalizedImpact}
        relatedCountries={relatedCountries}
        getLocalizedCountryName={getLocalizedCountryName}
        onClose={onCloseRightPanel}
        onIssueSelect={onIssueSelect}
        onIssueDrillDown={onIssueDrillDown}
        onSubIssueSelect={onSubIssueSelect}
        onBackFromDetail={onBackFromDetail}
        onReturnToTop10={onReturnToTop10}
        isDetailMode={isDetailMode}
        isSubIssueZoomLevel={isSubIssueZoomLevel}
        subIssueViewMode={subIssueViewMode}
      />

      <GlobeCountrySidebar
        visible={!isLanding}
        countryQuery={countryQuery}
        filteredCountries={filteredCountries}
        placeQuery={placeQuery}
        placeResults={placeResults}
        selectedPlaceId={selectedPlaceId}
        isPlaceSearching={isPlaceSearching}
        placeSearchError={placeSearchError}
        selectedCountryIso={selectedCountryIso}
        hoveredCountryIso={hoveredCountryIso}
        isFocusTransitioning={isFocusTransitioning}
        getLocalizedCountryName={getLocalizedCountryName}
        onQueryChange={onQueryChange}
        onPlaceQueryChange={onPlaceQueryChange}
        onPlaceSearch={onPlaceSearch}
        onPlaceFocus={onPlaceFocus}
        onCountryHover={onCountryHover}
        onCountryLeave={onCountryLeave}
        onCountryFocus={onCountryFocus}
      />

      <GlobeZoomBadge
        visible={!isLanding}
        isIssuePanelOpen={isIssuePanelOpen}
        zoomAltitude={zoomAltitude}
        isMapView={isMapView}
        mapZoom={mapZoom}
        mapExitToGlobeZoom={MAP_EXIT_TO_GLOBE_ZOOM}
      />

      <GlobeBottomGuide visible={!isLanding} />
    </div>
  );
}
