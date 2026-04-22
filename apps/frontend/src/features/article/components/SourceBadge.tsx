type SourceBadgeProps = {
  source: string;
};

export default function SourceBadge({ source }: SourceBadgeProps) {
  return (
    <span className="rounded bg-secondary px-2 py-1 text-xs">{source}</span>
  );
}
