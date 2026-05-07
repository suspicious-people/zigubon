export type GoogleMapCenter = {
  lat: number;
  lng: number;
};

export type GoogleLatLng = {
  lat: () => number;
  lng: () => number;
};

export type GoogleMapsEventListener = {
  remove: () => void;
};

export type GoogleMapOptions = {
  center: GoogleMapCenter;
  zoom: number;
  mapTypeId: "roadmap" | "satellite" | "hybrid";
  fullscreenControl: boolean;
  mapTypeControl: boolean;
  streetViewControl: boolean;
  gestureHandling: "greedy" | "none";
  zoomControl: boolean;
  draggable?: boolean;
  disableDoubleClickZoom?: boolean;
  keyboardShortcuts?: boolean;
  scrollwheel?: boolean;
};

export type GoogleMapInstance = {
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

export type GoogleMapConstructor = new (
  element: HTMLElement,
  options: GoogleMapOptions,
) => GoogleMapInstance;

export type GoogleMapMarkerLike = {
  setMap?: (map: null) => void;
  map?: GoogleMapInstance | null;
};

export type GoogleMapMarkerConstructor = new (options: {
  map: GoogleMapInstance;
  position: GoogleMapCenter;
  title: string;
}) => GoogleMapMarkerLike;

export type GoogleMapLibrary = {
  Map?: GoogleMapConstructor;
};

export type GoogleMarkerLibrary = {
  Marker?: GoogleMapMarkerConstructor;
  AdvancedMarkerElement?: new (options: {
    map: GoogleMapInstance;
    position: GoogleMapCenter;
    title?: string;
  }) => GoogleMapMarkerLike;
};

export type GoogleMapsNamespace = {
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
