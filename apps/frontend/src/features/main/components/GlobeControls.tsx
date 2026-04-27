import { Button } from "@/components/ui/action/button";

type GlobeControlsProps = {
  onReset?: () => void;
};

export default function GlobeControls({ onReset }: GlobeControlsProps) {
  return (
    <div className="absolute bottom-6 right-6 z-30">
      <Button type="button" variant="outline" size="sm" onClick={onReset}>
        Reset View
      </Button>
    </div>
  );
}
