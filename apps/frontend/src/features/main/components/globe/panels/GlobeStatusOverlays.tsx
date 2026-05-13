type GlobeZoomBadgeProps = {
  visible: boolean;
  zoomAltitude: number;
  isMapView: boolean;
  mapZoom: number | null;
};

export function GlobeZoomBadge({
  visible,
  zoomAltitude,
  isMapView,
  mapZoom,
}: GlobeZoomBadgeProps) {
  if (!visible) return null;

  return (
    <div
      className="absolute bottom-6 left-1/2 z-20 -translate-x-1/2 rounded-xl border border-border bg-card/80 px-3.5 py-2.5 backdrop-blur-md"
    >
      <div className="grid grid-cols-[7.5rem_1px_7.5rem] items-center gap-3">
        <div className="min-w-0 text-center">
          <p className="text-[11px] leading-tight text-muted-foreground">
            지구본 줌(3D)
          </p>
          <p className="h-6 text-xl font-semibold leading-6 tabular-nums text-foreground">
            {isMapView ? "-" : zoomAltitude.toFixed(2)}
          </p>
          <p className="text-[10px] leading-tight text-muted-foreground">
            {isMapView ? "토글로 3D 지구본 전환" : "드래그와 확대/축소 가능"}
          </p>
        </div>
        <div className="h-10 w-px bg-border" />
        <div className="min-w-0 text-center">
          <p className="text-[11px] leading-tight text-muted-foreground">
            지도 줌(2D)
          </p>
          <p className="h-6 text-xl font-semibold leading-6 tabular-nums text-foreground">
            {mapZoom !== null ? mapZoom.toFixed(1) : "-"}
          </p>
          <p className="text-[10px] leading-tight text-muted-foreground">
            {isMapView ? "드래그와 확대/축소 가능" : "토글로 2D 지도 전환"}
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
