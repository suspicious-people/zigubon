import { useMemo } from "react";
import type {
  CountryFeature,
  CountryIssueData,
  IssueData,
} from "@/features/main/components/globe/lib/globe.types";
import {
  normalizeCountryIso2,
  type RenderPolygonFeature,
} from "@/features/main/components/globe/lib/globeVisualization.shared";

type UseGlobeHoverContentParams = {
  countryIssueByIso: Map<string, CountryIssueData>;
  getLocalizedCountryName: (country: CountryFeature) => string;
  hoverD: RenderPolygonFeature | null;
  selectedIssue: IssueData | null;
};

export function useGlobeHoverContent({
  countryIssueByIso,
  getLocalizedCountryName,
  hoverD,
  selectedIssue,
}: UseGlobeHoverContentParams) {
  const hoverLayer = hoverD?.properties.__layer ?? "country";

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
    hoverLayer === "country" ? "" : "클릭 시 상세/분할 전환";

  const hoverCountryIso2 =
    hoverLayer === "country"
      ? normalizeCountryIso2(
          hoverD?.properties.ISO_A2 ?? hoverD?.properties.ISO_A3,
        )
      : null;

  return {
    hoverCountryIso2,
    hoverLayer,
    hoverSubtitle,
    hoverTitle,
  };
}
