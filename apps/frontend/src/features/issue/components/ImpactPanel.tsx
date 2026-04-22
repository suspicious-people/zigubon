type ImpactPanelProps = {
  score: number;
};

export default function ImpactPanel({ score }: ImpactPanelProps) {
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">Impact Score</p>
      <p className="text-2xl font-bold">{score.toFixed(1)}</p>
    </section>
  );
}
