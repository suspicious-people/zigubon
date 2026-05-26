import CountryIssueRightPanel from "@/features/main/components/globe/panels/CountryIssueRightPanel";
import { GlobeMiddleIssueList } from "@/features/main/components/globe/panels/GlobeMiddleIssueList";
import type {
  CountryFeature,
  CountryIssueData,
  IssueData,
  IssueSummaryGenerationState,
} from "@/features/main/components/globe/lib/globe.types";
import {
  normalizeCountryIso2,
  type RelatedCountryInfo,
} from "@/features/main/components/globe/lib/globeVisualization.shared";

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
  summaryGenerationState: IssueSummaryGenerationState;
  personalizedImpact: string;
  relatedCountries: RelatedCountryInfo[];
  relatedCountryGenerationState: IssueSummaryGenerationState;
  isRelatedCountryLinkViewOpen: boolean;
  countryReactionDetailRequest?: {
    id: number;
    countryIso: string;
  } | null;
  getLocalizedCountryName: (country: CountryFeature) => string;
  onClose: () => void;
  onIssueSelect: (issueId: string) => void;
  onIssueDrillDown: (issueId: string) => void;
  onSubIssueSelect: (subIssueId: string) => void;
  onArticleTitlesRefresh?: () => void;
  onRelatedCountryLinkViewToggle: () => void;
  onRelatedCountryPerspectiveOpen: (countryIso: string) => void;
  onBackFromDetail: () => void;
  onReturnToTop10: () => void;
  isDetailMode: boolean;
  isSubIssueZoomLevel: boolean;
  subIssueViewMode: "zoom" | "drilldown" | null;
};

export function GlobeIssuePanelSection({
  isVisible,
  selectedCountry,
  selectedCountryIssue,
  selectedIssue: _selectedIssue,
  panelSelectedIssueId,
  panelSelectedSubIssueId,
  rightPanelWidthCss,
  issueSummary,
  backgroundKnowledge,
  summaryGenerationState,
  personalizedImpact,
  relatedCountries,
  relatedCountryGenerationState,
  isRelatedCountryLinkViewOpen,
  countryReactionDetailRequest,
  getLocalizedCountryName,
  onClose,
  onIssueSelect,
  onIssueDrillDown,
  onSubIssueSelect,
  onArticleTitlesRefresh,
  onRelatedCountryLinkViewToggle,
  onRelatedCountryPerspectiveOpen,
  onBackFromDetail,
  onReturnToTop10,
  isDetailMode,
  isSubIssueZoomLevel,
  subIssueViewMode,
}: GlobeIssuePanelSectionProps) {
  if (!isVisible || !selectedCountry || !selectedCountryIssue) return null;

  return (
    <>
      {panelSelectedSubIssueId ? (
        <GlobeMiddleIssueList
          rightPanelWidthCss={rightPanelWidthCss}
          selectedCountryIssue={selectedCountryIssue}
          issueFeedStatus={selectedCountryIssue.issueFeedStatus}
          selectedIssueId={panelSelectedIssueId}
          selectedSubIssueId={panelSelectedSubIssueId}
          onIssueSelect={onIssueSelect}
          onIssueDrillDown={onIssueDrillDown}
          onSubIssueSelect={onSubIssueSelect}
          onBackFromDetail={onBackFromDetail}
          onReturnToTop10={onReturnToTop10}
          isDetailMode={isDetailMode}
          isSubIssueZoomLevel={isSubIssueZoomLevel}
          subIssueViewMode={subIssueViewMode}
        />
      ) : null}

      <CountryIssueRightPanel
        countryName={getLocalizedCountryName(selectedCountry)}
        countryCode={selectedCountry.properties.ISO_A3}
        countryIso2={normalizeCountryIso2(
          selectedCountry.properties.ISO_A2 ??
            selectedCountry.properties.ISO_A3,
        )}
        issues={selectedCountryIssue.issues}
        selectedIssueId={panelSelectedIssueId}
        selectedSubIssueId={panelSelectedSubIssueId}
        issueSummary={issueSummary}
        backgroundKnowledge={backgroundKnowledge}
        summaryGenerationState={summaryGenerationState}
        personalizedImpact={personalizedImpact}
        relatedCountries={relatedCountries}
        relatedCountryGenerationState={relatedCountryGenerationState}
        isRelatedCountryLinkViewOpen={isRelatedCountryLinkViewOpen}
        countryReactionDetailRequest={countryReactionDetailRequest}
        issueFeedStatus={selectedCountryIssue.issueFeedStatus}
        onClose={onClose}
        onSubIssueSelect={onSubIssueSelect}
        onArticleTitlesRefresh={onArticleTitlesRefresh}
        onRelatedCountryLinkViewToggle={onRelatedCountryLinkViewToggle}
        onRelatedCountryPerspectiveOpen={onRelatedCountryPerspectiveOpen}
      />
    </>
  );
}
