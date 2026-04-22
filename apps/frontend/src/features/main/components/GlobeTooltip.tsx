type GlobeTooltipProps = {
  title: string;
  description?: string;
};

export default function GlobeTooltip({
  title,
  description,
}: GlobeTooltipProps) {
  return (
    <div className="max-w-xs rounded-lg border border-border bg-card p-3 text-xs shadow-xl">
      <p className="font-semibold">{title}</p>
      {description ? (
        <p className="mt-1 text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}
