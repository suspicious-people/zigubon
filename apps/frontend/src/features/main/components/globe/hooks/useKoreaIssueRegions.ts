import { useMemo } from "react";
import { getPolygonCenter } from "@/features/main/components/globe/lib/globe.helpers";
import {
  getInteriorPointFromRing,
  getPrimaryRing,
  splitRingIntoArcs,
} from "@/features/main/components/globe/lib/globe.geometry";
import type {
  CountryFeature,
  CountryIssueData,
} from "@/features/main/components/globe/lib/globe.types";
import type { RenderPolygonFeature } from "@/features/main/components/globe/lib/globeVisualization.shared";

type UseKoreaIssueRegionsParams = {
  isKoreaSegmentationActive: boolean;
  selectedCountry: CountryFeature | null;
  selectedCountryIssue: CountryIssueData | null;
};

export function useKoreaIssueRegions({
  isKoreaSegmentationActive,
  selectedCountry,
  selectedCountryIssue,
}: UseKoreaIssueRegionsParams) {
  const koreaBaseRing = useMemo(() => {
    if (!selectedCountry || selectedCountry.properties.ISO_A3 !== "KOR")
      return [];
    return getPrimaryRing(selectedCountry);
  }, [selectedCountry]);

  const koreaInteriorCenter = useMemo(() => {
    if (koreaBaseRing.length < 3) return null;
    return getInteriorPointFromRing(koreaBaseRing);
  }, [koreaBaseRing]);

  const koreaIssueRegions = useMemo(() => {
    if (!isKoreaSegmentationActive || !selectedCountry || !selectedCountryIssue)
      return [];
    const issues = selectedCountryIssue.issues.slice(0, 10);
    const arcs = splitRingIntoArcs(koreaBaseRing, issues.length);
    const center = koreaInteriorCenter ?? getPolygonCenter(selectedCountry);
    const centerCoord: number[] = [center.lng, center.lat];

    return arcs.map((arc, index) => {
      const issue = issues[index];
      return {
        type: "Feature",
        properties: {
          ...selectedCountry.properties,
          __layer: "issue" as const,
          __issueId: issue?.id,
          __arc: arc,
        },
        geometry: {
          type: "Polygon",
          coordinates: [[centerCoord, ...arc, centerCoord]],
        },
      } as RenderPolygonFeature;
    });
  }, [
    isKoreaSegmentationActive,
    koreaBaseRing,
    koreaInteriorCenter,
    selectedCountry,
    selectedCountryIssue,
  ]);

  const koreaAllSubIssueRegions = useMemo(() => {
    if (
      !isKoreaSegmentationActive ||
      !selectedCountry ||
      !selectedCountryIssue ||
      koreaIssueRegions.length === 0
    ) {
      return [];
    }

    const center = koreaInteriorCenter ?? getPolygonCenter(selectedCountry);
    const centerCoord: number[] = [center.lng, center.lat];

    return koreaIssueRegions.flatMap((issueRegion) => {
      const issueId = issueRegion.properties.__issueId;
      const issue = selectedCountryIssue.issues.find(
        (item) => item.id === issueId,
      );
      if (!issue || issue.subIssues.length === 0) return [];

      const baseArc = issueRegion.properties.__arc;
      if (!baseArc || baseArc.length < 4) return [];

      const subArcs = splitRingIntoArcs(baseArc, issue.subIssues.length);
      return subArcs.map((arc, index) => {
        const subIssue = issue.subIssues[index];
        return {
          type: "Feature",
          properties: {
            ...issueRegion.properties,
            __layer: "subIssue" as const,
            __issueId: issue.id,
            __subIssueId: subIssue?.id,
            __arc: arc,
          },
          geometry: {
            type: "Polygon",
            coordinates: [[centerCoord, ...arc, centerCoord]],
          },
        } as RenderPolygonFeature;
      });
    });
  }, [
    isKoreaSegmentationActive,
    koreaInteriorCenter,
    koreaIssueRegions,
    selectedCountry,
    selectedCountryIssue,
  ]);

  return {
    koreaAllSubIssueRegions,
    koreaBaseRing,
    koreaInteriorCenter,
    koreaIssueRegions,
  };
}
