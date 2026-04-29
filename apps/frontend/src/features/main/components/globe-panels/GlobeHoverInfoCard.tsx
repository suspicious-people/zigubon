type GlobeHoverInfoCardProps = {
  visible: boolean;
  kind: "country" | "issue" | "subIssue";
  title: string;
  subtitle: string;
  topIssue: string | null;
};

export function GlobeHoverInfoCard({
  visible,
  kind,
  title,
  subtitle,
  topIssue,
}: GlobeHoverInfoCardProps) {
  if (!visible) return null;

  const kindStyle =
    kind === "subIssue"
      ? "border-cyan-300/45 bg-[linear-gradient(180deg,rgba(9,41,57,0.88),rgba(7,23,40,0.9))]"
      : kind === "issue"
        ? "border-sky-200/45 bg-[linear-gradient(180deg,rgba(24,48,76,0.86),rgba(10,24,43,0.9))]"
        : "border-indigo-200/30 bg-[linear-gradient(180deg,rgba(28,40,62,0.84),rgba(10,20,35,0.9))]";

  return (
    <div
      className={`absolute top-24 lg:top-28 left-6 lg:left-10 z-20 rounded-xl p-4 shadow-2xl border backdrop-blur-md transition-all duration-200 ${kindStyle}`}
    >
      <div className="text-primary font-bold text-xl">{title}</div>
      <div className="mt-1 text-sm text-cyan-50/75">{subtitle}</div>
      {topIssue && (
        <div className="mt-1 text-xs text-cyan-100/80">
          대표 이슈: {topIssue}
        </div>
      )}
    </div>
  );
}
