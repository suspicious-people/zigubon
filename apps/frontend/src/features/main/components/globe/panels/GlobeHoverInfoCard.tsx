type GlobeHoverInfoCardProps = {
  visible: boolean;
  kind: "country" | "issue" | "subIssue";
  countryIso2?: string | null;
  title: string;
  subtitle: string;
  topIssue: string | null;
};

export function GlobeHoverInfoCard({
  visible,
  kind,
  countryIso2,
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
  const normalizedCountryIso2 =
    countryIso2 && /^[a-z]{2}$/i.test(countryIso2)
      ? countryIso2.toLowerCase()
      : null;
  const flagImageUrl =
    kind === "country" && normalizedCountryIso2
      ? `/api/flags/${normalizedCountryIso2}.png`
      : null;

  return (
    <div
      className={`absolute top-24 lg:top-28 left-6 lg:left-10 z-20 min-h-[118px] w-[188px] overflow-hidden rounded-xl p-4 shadow-2xl border backdrop-blur-md transition-all duration-200 ${kindStyle}`}
    >
      {flagImageUrl && (
        <img
          aria-hidden="true"
          alt=""
          className="absolute inset-0 h-full w-full object-fill opacity-35"
          src={flagImageUrl}
        />
      )}
      {flagImageUrl && (
        <div className="absolute inset-0 bg-slate-950/25" aria-hidden="true" />
      )}
      <div className="relative z-10 text-primary font-bold text-xl">
        {title}
      </div>
      <div className="relative z-10 mt-1 text-sm text-cyan-50/75">
        {subtitle}
      </div>
      {topIssue && (
        <div className="relative z-10 mt-1 text-xs text-cyan-100/80">
          대표 이슈: {topIssue}
        </div>
      )}
    </div>
  );
}
