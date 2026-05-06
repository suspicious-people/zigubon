import { useEffect, useMemo, useState } from "react";
import { COUNTRY_ISSUES } from "@/features/main/components/globe/lib/globe.constants";
import { getPolygonCenter } from "@/features/main/components/globe/lib/globe.helpers";
import type {
  CountryFeature,
  CountryIssueData,
  IssueData,
  LabelData,
  SubIssueData,
} from "@/features/main/components/globe/lib/globe.types";
import {
  mapCountryIssueFeedToCountryIssueData,
  normalizeCountryIssueData,
} from "@/features/main/components/globe/lib/globeVisualization.issues";
import {
  getIssueRelationContext,
  getRelatedCountryCandidates,
  type RelatedCountryInfo,
} from "@/features/main/components/globe/lib/globeVisualization.shared";
import { getCountryIssueFeed } from "@/features/issue/service";

type UseGlobeIssueModelParams = {
  countries: CountryFeature[];
  labelData: LabelData[];
  viewCenter: { lat: number; lng: number };
  selectedCountry: CountryFeature | null;
  selectedIssueId: string | null;
  selectedSubIssueId: string | null;
  getLocalizedCountryName: (country: CountryFeature) => string;
};

export function useGlobeIssueModel({
  countries,
  labelData,
  viewCenter,
  selectedCountry,
  selectedIssueId,
  selectedSubIssueId,
  getLocalizedCountryName,
}: UseGlobeIssueModelParams) {
  const [apiCountryIssueByIso, setApiCountryIssueByIso] = useState<
    Record<string, CountryIssueData>
  >({});
  const [apiFailedCountryByIso, setApiFailedCountryByIso] = useState<
    Record<string, boolean>
  >({});
  const selectedCountryIso = selectedCountry?.properties.ISO_A3 ?? null;

  const labelCenterByIso = useMemo(() => {
    const centerMap = new Map<string, { lat: number; lng: number }>();
    for (const label of labelData) {
      centerMap.set(label.iso, { lat: label.lat, lng: label.lng });
    }
    return centerMap;
  }, [labelData]);

  const centerCountry = useMemo(() => {
    if (!countries.length) return null;
    const normalizeLngDiff = (diff: number) => {
      if (diff > 180) return diff - 360;
      if (diff < -180) return diff + 360;
      return diff;
    };

    let bestCountry: CountryFeature | null = null;
    let minDistanceScore = Number.POSITIVE_INFINITY;

    for (const country of countries) {
      const iso = country.properties.ISO_A3;
      const center = labelCenterByIso.get(iso) ?? getPolygonCenter(country);
      const latDiff = center.lat - viewCenter.lat;
      const lngDiff = normalizeLngDiff(center.lng - viewCenter.lng);
      const distanceScore = latDiff * latDiff + lngDiff * lngDiff;

      if (distanceScore < minDistanceScore) {
        minDistanceScore = distanceScore;
        bestCountry = country;
      }
    }

    return bestCountry;
  }, [countries, labelCenterByIso, viewCenter]);

  useEffect(() => {
    if (!selectedCountryIso) return;
    if (apiCountryIssueByIso[selectedCountryIso]) return;
    if (apiFailedCountryByIso[selectedCountryIso]) return;

    let cancelled = false;

    getCountryIssueFeed(selectedCountryIso)
      .then((feed) => {
        if (cancelled) return;
        setApiCountryIssueByIso((current) => ({
          ...current,
          [selectedCountryIso]: mapCountryIssueFeedToCountryIssueData(feed),
        }));
      })
      .catch(() => {
        if (cancelled) return;
        setApiFailedCountryByIso((current) => ({
          ...current,
          [selectedCountryIso]: true,
        }));
      });

    return () => {
      cancelled = true;
    };
  }, [apiCountryIssueByIso, apiFailedCountryByIso, selectedCountryIso]);

  const countryNameByIso = useMemo(() => {
    const nameMap = new Map<string, string>();
    for (const country of countries) {
      nameMap.set(country.properties.ISO_A3, getLocalizedCountryName(country));
    }
    return nameMap;
  }, [countries, getLocalizedCountryName]);

  const countryIssueByIso = useMemo(() => {
    const issueMap = new Map<string, CountryIssueData>();
    for (const country of countries) {
      const iso = country.properties.ISO_A3;
      const baseCountryIssueData = COUNTRY_ISSUES[iso];
      if (!baseCountryIssueData) continue;
      issueMap.set(iso, normalizeCountryIssueData(baseCountryIssueData, iso));
    }

    for (const [iso, apiCountryIssueData] of Object.entries(
      apiCountryIssueByIso,
    )) {
      issueMap.set(iso, apiCountryIssueData);
    }

    return issueMap;
  }, [apiCountryIssueByIso, countries]);

  const countryTopIssueByIso = useMemo(() => {
    const topIssueMap = new Map<string, string>();
    for (const [iso, countryIssueData] of countryIssueByIso) {
      topIssueMap.set(
        iso,
        countryIssueData.issues[0]?.title ?? "이슈 정보 없음",
      );
    }
    return topIssueMap;
  }, [countryIssueByIso]);

  const selectedCountryIssue = useMemo(() => {
    if (!selectedCountry) return null;
    const iso = selectedCountry.properties.ISO_A3;
    return countryIssueByIso.get(iso) ?? null;
  }, [countryIssueByIso, selectedCountry]);

  const selectedIssue = useMemo<IssueData | null>(() => {
    if (!selectedCountryIssue) return null;
    if (!selectedIssueId) return selectedCountryIssue.issues[0] ?? null;
    return (
      selectedCountryIssue.issues.find(
        (issue) => issue.id === selectedIssueId,
      ) ??
      selectedCountryIssue.issues[0] ??
      null
    );
  }, [selectedCountryIssue, selectedIssueId]);

  const selectedSubIssue = useMemo<SubIssueData | null>(() => {
    if (!selectedIssue || !selectedSubIssueId) return null;
    return (
      selectedIssue.subIssues.find(
        (subIssue) => subIssue.id === selectedSubIssueId,
      ) ?? null
    );
  }, [selectedIssue, selectedSubIssueId]);

  const relatedCountries = useMemo<RelatedCountryInfo[]>(() => {
    if (
      !selectedCountry ||
      !selectedIssue ||
      !selectedIssueId ||
      selectedSubIssue
    )
      return [];
    const selectedCountryCode = selectedCountry.properties.ISO_A3;
    const selectedCountryName = getLocalizedCountryName(selectedCountry);
    const availableCountryCodes = new Set(
      countries.map((country) => country.properties.ISO_A3),
    );

    return getRelatedCountryCandidates(selectedIssue.title)
      .filter(
        (iso) => iso !== selectedCountryCode && availableCountryCodes.has(iso),
      )
      .slice(0, 4)
      .map((iso) => {
        const name = countryNameByIso.get(iso) ?? iso;
        const context = getIssueRelationContext(selectedIssue.title);
        return {
          iso,
          name,
          description: `${name}은(는) ${selectedCountryName}의 "${selectedIssue.title}" 이슈와 연결되는 ${context} 흐름에서 함께 관찰해야 하는 국가입니다.`,
        };
      });
  }, [
    countries,
    countryNameByIso,
    getLocalizedCountryName,
    selectedCountry,
    selectedIssue,
    selectedIssueId,
    selectedSubIssue,
  ]);

  const relatedCountryCodes = useMemo(
    () => new Set(relatedCountries.map((country) => country.iso)),
    [relatedCountries],
  );

  const panelIssueSummary = useMemo(() => {
    if (!selectedIssue) return "";
    if (selectedSubIssue) {
      return (
        selectedSubIssue.summary ||
        selectedSubIssue.detail ||
        `"${selectedIssue.title}" 이슈에서 "${selectedSubIssue.title}"의 핵심 흐름을 확인하고 있습니다.`
      );
    }
    return selectedIssue.summary;
  }, [selectedIssue, selectedSubIssue]);

  const panelBackgroundKnowledge = useMemo(() => {
    if (!selectedIssue) return "";
    const context = getIssueRelationContext(selectedIssue.title);
    if (selectedSubIssue) {
      return (
        selectedSubIssue.background ||
        selectedIssue.background ||
        `"${selectedSubIssue.title}"을 이해하려면 상위 이슈인 "${selectedIssue.title}"의 ${context} 구조를 먼저 봐야 합니다. 정책 변화 속도, 주요국 반응, 공급·수요 지표를 함께 확인하면 맥락을 빠르게 읽을 수 있습니다.`
      );
    }
    return (
      selectedIssue.background ||
      `"${selectedIssue.title}"은(는) ${context} 축에서 움직이는 이슈입니다. 글로벌 정책, 주요국 현장 신호, 산업 체인 변화를 함께 봐야 변화의 원인을 더 정확히 해석할 수 있습니다.`
    );
  }, [selectedIssue, selectedSubIssue]);

  const panelPersonalizedImpact = useMemo(() => {
    if (!selectedIssue) return "";
    if (selectedSubIssue) {
      return `개인 관심사에서는 "${selectedSubIssue.title}"이 소비 물가, 일자리 안정성, 투자 변동성에 직접 영향을 줄 수 있습니다. 본인의 관심 산업·자산·직무와 연결된 영향을 우선순위로 점검하는 것이 좋습니다.`;
    }
    return `"${selectedIssue.title}"은 개인에게 생활비, 커리어 기회, 자산 가격 변동으로 체감될 수 있습니다. 사용자의 관심사(산업/투자/소비 패턴)에 맞춰 영향 경로를 분리해 보면 의사결정이 쉬워집니다.`;
  }, [selectedIssue, selectedSubIssue]);

  return {
    centerCountry,
    countryIssueByIso,
    countryNameByIso,
    countryTopIssueByIso,
    labelCenterByIso,
    panelBackgroundKnowledge,
    panelIssueSummary,
    panelPersonalizedImpact,
    relatedCountries,
    relatedCountryCodes,
    selectedCountryIssue,
    selectedIssue,
    selectedSubIssue,
  };
}
