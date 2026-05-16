import { describe, expect, it } from "vitest";
import {
  getDisplayRelatedCountries,
  resolveEffectiveSelectedIssueId,
} from "@/features/main/components/globe/hooks/useGlobeIssueModel";
import type {
  CountryFeature,
  IssueData,
} from "@/features/main/components/globe/lib/globe.types";

function country(iso: string): CountryFeature {
  return {
    type: "Feature",
    properties: {
      NAME: iso,
      ISO_A3: iso,
      POP_EST: 0,
    },
    geometry: {
      type: "Polygon",
      coordinates: [],
    },
  };
}

function issue(id: string, relatedCountryCode: string): IssueData {
  return {
    id,
    title: "기본 이슈",
    summary: "요약",
    relatedCountries: [
      {
        countryCode: relatedCountryCode,
        countryName: relatedCountryCode,
        role: "AFFECTED",
        score: 50,
        evidenceArticleCount: 1,
        sourceCount: 1,
        evidenceType: "INFERRED",
        description: "관련 국가 설명",
      },
    ],
    subIssues: [],
  };
}

describe("useGlobeIssueModel helpers", () => {
  it("selectedIssueId가 null이면 현재 기본 표시 이슈 id를 effective id로 사용한다", () => {
    const defaultIssue = issue("00000000-0000-0000-0000-000000000001", "USA");

    expect(resolveEffectiveSelectedIssueId(null, defaultIssue)).toBe(
      defaultIssue.id,
    );
  });

  it("selectedIssueId가 null이어도 기본 첫 번째 이슈의 relatedCountries를 표시한다", () => {
    const selectedIssue = issue("00000000-0000-0000-0000-000000000001", "USA");
    const relatedCountries = getDisplayRelatedCountries({
      countries: [country("JPN"), country("USA")],
      selectedCountry: country("JPN"),
      selectedCountryIso: "JPN",
      selectedDateTimeIso: null,
      selectedIssue,
      selectedIssueId: null,
      selectedSubIssue: null,
      completedRelatedCountryKeys: new Set([`JPN:${selectedIssue.id}:latest`]),
    });

    expect(relatedCountries.map((item) => item.iso)).toEqual(["USA"]);
  });

  it("명시적으로 다른 이슈를 선택하면 해당 이슈의 relatedCountries를 표시한다", () => {
    const selectedIssue = issue("00000000-0000-0000-0000-000000000002", "KOR");
    const relatedCountries = getDisplayRelatedCountries({
      countries: [country("JPN"), country("USA"), country("KOR")],
      selectedCountry: country("JPN"),
      selectedCountryIso: "JPN",
      selectedDateTimeIso: null,
      selectedIssue,
      selectedIssueId: selectedIssue.id,
      selectedSubIssue: null,
      completedRelatedCountryKeys: new Set([`JPN:${selectedIssue.id}:latest`]),
    });

    expect(relatedCountries.map((item) => item.iso)).toEqual(["KOR"]);
  });
});
