import CountryIssueRightPanel from "@/features/main/components/CountryIssueRightPanel";
import type { CountryFeature, CountryIssueData, IssueData } from "@/features/main/components/globe.types";

type RelatedCountryInfo = {
  iso: string;
  name: string;
  description: string;
};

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
      <div className="text-cyan-50/75 text-sm mt-1">{subtitle}</div>
      {topIssue && (
        <div className="text-cyan-100/80 text-xs mt-1">탑1 이슈: {topIssue}</div>
      )}
    </div>
  );
}

type GlobeSubIssueFloatingListProps = {
  rightPanelWidthCss: string;
  selectedIssue: IssueData;
  selectedSubIssueId: string;
  onSubIssueSelect: (subIssueId: string) => void;
};

export function GlobeSubIssueFloatingList({
  rightPanelWidthCss,
  selectedIssue,
  selectedSubIssueId,
  onSubIssueSelect,
}: GlobeSubIssueFloatingListProps) {
  return (
    <div
      className="absolute top-1/2 -translate-y-1/2 z-30 w-[300px] p-6 lg:flex flex-col gap-6 pointer-events-none"
      style={{ right: rightPanelWidthCss }}
    >
      <div className="pointer-events-auto flex flex-col gap-4">
        {selectedIssue.subIssues.map((sub) => {
          const isActive = sub.id === selectedSubIssueId;
          return (
            <button
              key={sub.id}
              onClick={() => onSubIssueSelect(sub.id)}
              className={`group flex items-center gap-4 text-left transition-all ${isActive ? "scale-105" : "hover:translate-x-2"
                }`}
            >
              <div
                className={`h-px transition-all ${isActive
                    ? "w-12 bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]"
                    : "w-6 bg-white/30 group-hover:bg-white/60 group-hover:w-8"
                  }`}
              />
              <span
                className={`text-lg tracking-wide transition-colors ${isActive
                    ? "text-cyan-200 font-bold drop-shadow-[0_0_4px_rgba(34,211,238,0.5)]"
                    : "text-white/60 group-hover:text-white"
                  }`}
              >
                {sub.title}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

type GlobeIssuePanelSectionProps = {
  isVisible: boolean;
  selectedCountry: CountryFeature | null;
  selectedCountryIssue: CountryIssueData | null;
  selectedIssue: IssueData | null;
  panelSelectedIssueId: string | null;
  panelSelectedSubIssueId: string | null;
  rightPanelWidthCss: string;
  issueSummary: string;
  backgroundKnowledge: string;
  personalizedImpact: string;
  relatedCountries: RelatedCountryInfo[];
  getLocalizedCountryName: (country: CountryFeature) => string;
  onClose: () => void;
  onSubIssueSelect: (subIssueId: string) => void;
};

export function GlobeIssuePanelSection({
  isVisible,
  selectedCountry,
  selectedCountryIssue,
  selectedIssue,
  panelSelectedIssueId,
  panelSelectedSubIssueId,
  rightPanelWidthCss,
  issueSummary,
  backgroundKnowledge,
  personalizedImpact,
  relatedCountries,
  getLocalizedCountryName,
  onClose,
  onSubIssueSelect,
}: GlobeIssuePanelSectionProps) {
  if (!isVisible || !selectedCountry || !selectedCountryIssue) return null;

  return (
    <>
      {panelSelectedSubIssueId && selectedIssue && (
        <GlobeSubIssueFloatingList
          rightPanelWidthCss={rightPanelWidthCss}
          selectedIssue={selectedIssue}
          selectedSubIssueId={panelSelectedSubIssueId}
          onSubIssueSelect={onSubIssueSelect}
        />
      )}

      <CountryIssueRightPanel
        countryName={getLocalizedCountryName(selectedCountry)}
        countryCode={selectedCountry.properties.ISO_A3}
        issues={selectedCountryIssue.issues}
        selectedIssueId={panelSelectedIssueId}
        selectedSubIssueId={panelSelectedSubIssueId}
        issueSummary={issueSummary}
        backgroundKnowledge={backgroundKnowledge}
        personalizedImpact={personalizedImpact}
        relatedCountries={relatedCountries}
        onClose={onClose}
        onSubIssueSelect={onSubIssueSelect}
      />
    </>
  );
}

type GlobeCountrySidebarProps = {
  visible: boolean;
  countryQuery: string;
  filteredCountries: CountryFeature[];
  countryCount: number;
  selectedCountryIso: string | null;
  hoveredCountryIso: string | null;
  isFocusTransitioning: boolean;
  getLocalizedCountryName: (country: CountryFeature) => string;
  onQueryChange: (query: string) => void;
  onCountryHover: (country: CountryFeature) => void;
  onCountryLeave: () => void;
  onCountryFocus: (country: CountryFeature) => void;
};

export function GlobeCountrySidebar({
  visible,
  countryQuery,
  filteredCountries,
  countryCount,
  selectedCountryIso,
  hoveredCountryIso,
  isFocusTransitioning,
  getLocalizedCountryName,
  onQueryChange,
  onCountryHover,
  onCountryLeave,
  onCountryFocus,
}: GlobeCountrySidebarProps) {
  if (!visible) return null;

  return (
    <div className="absolute right-0 top-[73px] bottom-0 z-40 w-56 bg-card/70 backdrop-blur-md border-l border-border overflow-hidden hidden lg:flex lg:flex-col">
      <div className="p-4 border-b border-border">
        <h2 className="text-foreground font-semibold">Countries</h2>
        <p className="text-muted-foreground text-xs mt-1">
          {filteredCountries.length} / {countryCount} nations
        </p>
      </div>
      <div className="px-3 py-3 border-b border-border">
        <input
          type="text"
          value={countryQuery}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search country / ISO"
          className="w-full rounded-md border border-border bg-background/80 px-2 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
      </div>
      <div className="overflow-y-auto flex-1 p-2">
        {filteredCountries.length === 0 ? (
          <div className="px-3 py-4 text-xs text-muted-foreground">
            검색 결과가 없습니다.
          </div>
        ) : (
          filteredCountries.map((country) => {
            const iso = country.properties.ISO_A3;
            const isSelected = selectedCountryIso === iso;
            const isHoveredCountry = hoveredCountryIso === iso;

            return (
              <div
                key={iso}
                className={`px-3 py-2.5 rounded-lg cursor-pointer transition-all ${isSelected
                    ? "bg-primary/20 text-primary font-medium"
                    : isHoveredCountry
                      ? "bg-secondary/70 text-foreground"
                      : "text-foreground/70 hover:bg-secondary hover:text-foreground"
                  }`}
                onMouseEnter={() => {
                  if (isFocusTransitioning) return;
                  onCountryHover(country);
                }}
                onMouseLeave={() => {
                  if (isFocusTransitioning) return;
                  onCountryLeave();
                }}
                onClick={() => onCountryFocus(country)}
              >
                <p className="truncate text-sm leading-tight">
                  {getLocalizedCountryName(country)}
                </p>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

type GlobeZoomBadgeProps = {
  visible: boolean;
  isIssuePanelOpen: boolean;
  zoomAltitude: number;
};

export function GlobeZoomBadge({
  visible,
  isIssuePanelOpen,
  zoomAltitude,
}: GlobeZoomBadgeProps) {
  if (!visible) return null;

  return (
    <div
      className={`absolute right-4 bottom-6 z-20 bg-card/80 border border-border rounded-xl px-4 py-3 backdrop-blur-md ${isIssuePanelOpen
          ? "lg:right-[calc(clamp(480px,44vw,760px)+220px)]"
          : "lg:right-[600px]"
        }`}
    >
      <p className="text-muted-foreground text-xs">Zoom (altitude)</p>
      <p className="text-foreground text-lg font-semibold leading-tight">
        {zoomAltitude.toFixed(2)}
      </p>
    </div>
  );
}

type GlobeBottomGuideProps = {
  visible: boolean;
};

export function GlobeBottomGuide({ visible }: GlobeBottomGuideProps) {
  if (!visible) return null;

  return (
    <div className="absolute bottom-6 left-6 lg:left-10 z-10">
      <p className="text-muted-foreground text-xs lg:text-sm">
        드래그하여 회전 | 스크롤로 확대/축소
      </p>
    </div>
  );
}
