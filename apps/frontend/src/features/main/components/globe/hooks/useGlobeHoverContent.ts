import { useMemo } from "react";
import type {
  CountryFeature,
  CountryIssueData,
  IssueData,
} from "@/features/main/components/globe/lib/globe.types";
import type { RenderPolygonFeature } from "@/features/main/components/globe/lib/globeVisualization.shared";

type UseGlobeHoverContentParams = {
  countryIssueByIso: Map<string, CountryIssueData>;
  countryTopIssueByIso: Map<string, string>;
  getLocalizedCountryName: (country: CountryFeature) => string;
  hideMainIssuesByZoom: boolean;
  hideMainIssuesInSubIssueDetail: boolean;
  hoverD: RenderPolygonFeature | null;
  isCountryInteractionDisabled: boolean;
  selectedIssue: IssueData | null;
};

export function useGlobeHoverContent({
  countryIssueByIso,
  countryTopIssueByIso,
  getLocalizedCountryName,
  hideMainIssuesByZoom,
  hideMainIssuesInSubIssueDetail,
  hoverD,
  isCountryInteractionDisabled,
  selectedIssue,
}: UseGlobeHoverContentParams) {
  const hoverLayer = hoverD?.properties.__layer ?? "country";
  const hoverCountryTopIssue = useMemo(() => {
    if (isCountryInteractionDisabled) return null;
    if (hideMainIssuesInSubIssueDetail) return null;
    if (hideMainIssuesByZoom) return null;
    if (!hoverD || (hoverD.properties.__layer ?? "country") !== "country") {
      return null;
    }
    return countryTopIssueByIso.get(hoverD.properties.ISO_A3) ?? null;
  }, [
    countryTopIssueByIso,
    hideMainIssuesByZoom,
    hideMainIssuesInSubIssueDetail,
    hoverD,
    isCountryInteractionDisabled,
  ]);

  const hoverIssueTitle = useMemo(() => {
    if (!hoverD) return null;
    const issueId = hoverD.properties.__issueId;
    if (!issueId) return null;
    const hoveredCountryIssue =
      countryIssueByIso.get(hoverD.properties.ISO_A3) ?? null;
    if (!hoveredCountryIssue) return null;
    return (
      hoveredCountryIssue.issues.find((issue) => issue.id === issueId)?.title ??
      null
    );
  }, [countryIssueByIso, hoverD]);

  const hoverSubIssueTitle = useMemo(() => {
    if (!hoverD || !selectedIssue) return null;
    const subIssueId = hoverD.properties.__subIssueId;
    if (!subIssueId) return null;
    return (
      selectedIssue.subIssues.find((subIssue) => subIssue.id === subIssueId)
        ?.title ?? null
    );
  }, [hoverD, selectedIssue]);

  const hoverTitle = useMemo(() => {
    if (!hoverD) return "";
    if (hoverLayer === "issue") {
      return `이슈: ${hoverIssueTitle ?? hoverD.properties.__issueId ?? ""}`;
    }
    if (hoverLayer === "subIssue") {
      return `서브이슈: ${hoverSubIssueTitle ?? hoverD.properties.__subIssueId ?? ""}`;
    }
    return getLocalizedCountryName(hoverD);
  }, [
    getLocalizedCountryName,
    hoverD,
    hoverIssueTitle,
    hoverLayer,
    hoverSubIssueTitle,
  ]);

  const hoverSubtitle =
    hoverLayer === "country"
      ? `ISO: ${hoverD?.properties.ISO_A3 ?? ""}`
      : "클릭 시 상세/분할 전환";

  const hoverCountryIso2 =
    hoverLayer === "country" ? (hoverD?.properties.ISO_A2 ?? null) : null;

  return {
    hoverCountryIso2,
    hoverCountryTopIssue,
    hoverLayer,
    hoverSubtitle,
    hoverTitle,
  };
}
