type IssueSummaryCardProps = {
  title: string;
  summary: string;
};

export default function IssueSummaryCard({ title, summary }: IssueSummaryCardProps) {
  return (
    <article className="rounded-xl border border-border bg-card p-4">
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-2 text-sm text-muted-foreground">{summary}</p>
    </article>
  );
}
