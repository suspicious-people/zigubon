"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import dynamic from "next/dynamic";
import type { GlobeMethods } from "react-globe.gl";
import {
  GlobeBottomGuide,
  GlobeCountrySidebar,
  GlobeHoverInfoCard,
  GlobeIssuePanelSection,
  GlobeZoomBadge,
} from "@/features/main/components/GlobeVisualizationPanels";
import { STAR_FIELD } from "@/features/main/components/globe.helpers";
import type {
  CountryFeature,
  CountryIssueData,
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
const GLOBE_TEXTURE_URL = "/textures/earth-topo-bathy-5400x2700.png";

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
  getPolygonAltitude: (d: object) => number;
  onPolygonHover: (d: object | null) => void;
  onPolygonClick: (d: object) => void;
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
  onSubIssueSelect: (subIssueId: string) => void;
  countryQuery: string;
  filteredCountries: CountryFeature[];
  countryCount: number;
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
  getPolygonAltitude,
  onPolygonHover,
  onPolygonClick,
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
  onSubIssueSelect,
  countryQuery,
  filteredCountries,
  countryCount,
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
  const [mapError, setMapError] = useState<string | null>(null);
  const [mapZoom, setMapZoom] = useState<number | null>(null);
  const canShowMapView = !isLanding;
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
  const mapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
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
      } else if (
        typeof markerLibrary.AdvancedMarkerElement === "function"
      ) {
        markerConstructorRef.current =
          markerLibrary.AdvancedMarkerElement as unknown as GoogleMapMarkerConstructor;
      }
    }

    if (!mapConstructorRef.current && typeof mapsApi.Map === "function") {
      mapConstructorRef.current = mapsApi.Map;
    }
    if (
      !markerConstructorRef.current &&
      typeof mapsApi.Marker === "function"
    ) {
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
    if (zoomAltitude <= AUTO_MAP_SWITCH_ALTITUDE) {
      setIsMapView(true);
    }
  }, [canShowMapView, zoomAltitude]);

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
    if (!canShowMapView || !isLoaded || typeof window === "undefined") return;
    if (!mapsApiKey) {
      setMapError(
        "NEXT_PUBLIC_GOOGLE_MAPS_API_KEY가 없어 2D 지도를 불러올 수 없습니다.",
      );
      return;
    }
    setMapError(null);

    let cancelled = false;
    const initializeMap = async (attempt = 0) => {
      if (
        cancelled ||
        !mapContainerRef.current ||
        !window.google?.maps
      ) {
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
          setMapError("Google Maps 초기화가 지연되고 있습니다. 새로고침 후 다시 시도해 주세요.");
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
        setMapError("Google Maps 스크립트가 준비되지 않았습니다. 새로고침 후 다시 시도해 주세요.");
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
  }, [
    canShowMapView,
    ensureGoogleMapConstructors,
    isLoaded,
    mapsApiKey,
  ]);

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
    setMapZoom((previousZoom) =>
      previousZoom === zoom ? previousZoom : zoom,
    );
  }, [isMapView]);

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
      {canShowMapView && (
        <div className="absolute top-24 lg:top-28 right-4 z-30 rounded-xl border border-border bg-card/80 px-3 py-2 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMapView((prev) => !prev)}
              className="rounded-md border border-border bg-background/80 px-2.5 py-1.5 text-xs text-foreground"
            >
              {isMapView ? "3D 지구본 보기" : "2D 지도 보기"}
            </button>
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
              globeImageUrl={GLOBE_TEXTURE_URL}
              bumpImageUrl="//unpkg.com/three-globe/example/img/earth-topology.png"
              backgroundImageUrl={
                isLanding
                  ? undefined
                  : "//unpkg.com/three-globe/example/img/night-sky.png"
              }
              backgroundColor="rgba(0,0,0,0)"
              polygonsData={displayPolygons}
              polygonCapColor={() => "rgba(0, 0, 0, 0)"}
              polygonSideColor={() => "rgba(0, 0, 0, 0)"}
              polygonStrokeColor={(d) => getPolygonCapColor(d)}
              polygonAltitude={getPolygonAltitude}
              onPolygonHover={onPolygonHover}
              onPolygonClick={onPolygonClick}
              onZoom={onZoom}
              polygonsTransitionDuration={200}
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
        onSubIssueSelect={onSubIssueSelect}
      />

      <GlobeCountrySidebar
        visible={!isLanding && !isIssuePanelOpen}
        countryQuery={countryQuery}
        filteredCountries={filteredCountries}
        countryCount={countryCount}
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
