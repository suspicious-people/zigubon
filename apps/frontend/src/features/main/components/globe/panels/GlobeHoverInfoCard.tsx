import { normalizeCountryIso2 } from "@/features/main/components/globe/lib/globeVisualization.shared";

type GlobeHoverInfoCardProps = {
  visible: boolean;
  kind: "country" | "issue" | "subIssue";
  countryIso2?: string | null;
  title: string;
  subtitle: string;
};

export function GlobeHoverInfoCard({
  visible,
  kind,
  countryIso2,
  title,
  subtitle,
}: GlobeHoverInfoCardProps) {
  if (!visible) return null;

  const kindStyle =
    kind === "subIssue"
      ? "bg-[linear-gradient(90deg,rgba(9,41,57,0.88)_0%,rgba(7,23,40,0.72)_68%,rgba(7,23,40,0)_100%)]"
      : kind === "issue"
        ? "bg-[linear-gradient(90deg,rgba(24,48,76,0.86)_0%,rgba(10,24,43,0.7)_68%,rgba(10,24,43,0)_100%)]"
        : "bg-transparent";
  const normalizedCountryIso2 =
    normalizeCountryIso2(countryIso2)?.toLowerCase() ?? null;
  const flagImageUrl =
    kind === "country" && normalizedCountryIso2
      ? `/api/flags/${normalizedCountryIso2}.png?size=icon`
      : null;

  return (
    <div
      className={`absolute right-5 top-20 z-40 aspect-[3/2] w-[clamp(188px,13vw,220px)] overflow-hidden rounded-[1.25rem] p-4 shadow-2xl transition-all duration-200 ${kindStyle}`}
    >
      {flagImageUrl && (
        <div
          aria-hidden="true"
          className="absolute inset-0 -translate-x-2 bg-contain bg-center bg-no-repeat opacity-34"
          style={{
            backgroundImage: `url(${flagImageUrl})`,
            maskImage:
              "linear-gradient(90deg,transparent 0%,rgba(0,0,0,0.45) 12%,black 26%,black 74%,rgba(0,0,0,0.45) 88%,transparent 100%)",
            WebkitMaskImage:
              "linear-gradient(90deg,transparent 0%,rgba(0,0,0,0.45) 12%,black 26%,black 74%,rgba(0,0,0,0.45) 88%,transparent 100%)",
          }}
        />
      )}
      {flagImageUrl && (
        <div
          className="absolute inset-0 bg-[linear-gradient(90deg,rgba(2,6,23,0)_0%,rgba(2,6,23,0.14)_22%,rgba(2,6,23,0.22)_50%,rgba(2,6,23,0.14)_78%,rgba(2,6,23,0)_100%)]"
          aria-hidden="true"
        />
      )}
      <div
        className={
          flagImageUrl
            ? "absolute left-4 top-4 z-20 text-lg font-bold text-white/82 [text-shadow:0_0_10px_rgba(255,255,255,0.34),0_1px_8px_rgba(0,0,0,0.5)]"
            : "relative z-10 text-lg font-bold text-white [text-shadow:0_0_10px_rgba(255,255,255,0.42),0_1px_8px_rgba(0,0,0,0.65)]"
        }
      >
        {title}
      </div>
      {subtitle && (
        <div className="relative z-10 mt-1 text-sm text-cyan-50/75">
          {subtitle}
        </div>
      )}
    </div>
  );
}
