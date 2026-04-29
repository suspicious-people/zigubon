type GlobeZoomBadgeProps = {
  visible: boolean;
  isIssuePanelOpen: boolean;
  zoomAltitude: number;
  isMapView: boolean;
  mapZoom: number | null;
  mapExitToGlobeZoom: number;
};

export function GlobeZoomBadge({
  visible,
  isIssuePanelOpen,
  zoomAltitude,
  isMapView,
  mapZoom,
  mapExitToGlobeZoom,
}: GlobeZoomBadgeProps) {
  if (!visible) return null;

  return (
    <div
      className={`absolute right-4 bottom-6 z-20 bg-card/80 border border-border rounded-xl px-4 py-3 backdrop-blur-md ${
        isIssuePanelOpen
          ? "lg:right-[calc(clamp(480px,44vw,760px)+220px)]"
          : "lg:right-[600px]"
      }`}
    >
      <div className="flex items-end gap-4">
        <div>
          <p className="text-xs text-muted-foreground">지구본 줌(고도)</p>
          <p className="text-lg font-semibold leading-tight text-foreground">
            {zoomAltitude.toFixed(2)}
          </p>
        </div>
        <div className="h-8 w-px bg-border" />
        <div>
          <p className="text-xs text-muted-foreground">지도 줌(2D)</p>
          <p className="text-lg font-semibold leading-tight text-foreground">
            {mapZoom !== null ? mapZoom.toFixed(1) : "-"}
          </p>
          <p className="text-[10px] leading-tight text-muted-foreground">
            {isMapView
              ? `${mapExitToGlobeZoom.toFixed(1)} 미만이면 3D로 복귀`
              : "2D에서 확대/축소 가능"}
          </p>
        </div>
      </div>
    </div>
  );
}

type GlobeBottomGuideProps = {
  visible: boolean;
};

export function GlobeBottomGuide({ visible }: GlobeBottomGuideProps) {
  if (!visible) return null;

  return (
    <div className="absolute bottom-6 left-6 z-10 lg:left-10">
      <p className="text-xs text-muted-foreground lg:text-sm">
        드래그로 회전 | 스크롤로 확대/축소
      </p>
    </div>
  );
}
