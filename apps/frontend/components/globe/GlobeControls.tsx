type GlobeControlsProps = {
  onReset?: () => void;
};

export default function GlobeControls({ onReset }: GlobeControlsProps) {
  return (
    <div className="absolute bottom-6 right-6 z-30">
      <button
        type="button"
        className="rounded-md border border-border bg-card px-3 py-2 text-xs hover:bg-accent/50"
        onClick={onReset}
      >
        Reset View
      </button>
    </div>
  );
}
