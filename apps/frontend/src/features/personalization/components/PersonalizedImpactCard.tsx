type PersonalizedImpactCardProps = {
  label: string;
  value: number;
};

export default function PersonalizedImpactCard({
  label,
  value,
}: PersonalizedImpactCardProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold">{value.toFixed(1)}</p>
    </div>
  );
}
