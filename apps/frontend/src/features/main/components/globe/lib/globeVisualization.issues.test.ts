import { describe, expect, it } from "vitest";
import { mapCountryIssueFeedToCountryIssueData } from "@/features/main/components/globe/lib/globeVisualization.issues";
import type { CountryIssueFeed } from "@/features/issue/types";

function createFeed(
  fallbackType: "NORMAL" | "EXTRACTIVE_FALLBACK" | "EMPTY_FALLBACK",
): CountryIssueFeed {
  return {
    countryCode: "JPN",
    pipelineRun: null,
    issues: [
      {
        id: "root-1",
        title: "일본 자동차 이슈",
        summary: "기사 기반 요약입니다.",
        background: "시장 관심 확대 - 배경\n관련 보도가 이어지고 있어요.",
        summaryStatus: {
          status: "READY",
          fallbackType,
          sourceArticleCount: fallbackType === "EMPTY_FALLBACK" ? 0 : 1,
          usedArticleCount: fallbackType === "EMPTY_FALLBACK" ? 0 : 1,
        },
        hotScore: 1,
        relatedCountries: [],
        summaryArticles: [],
        subIssues: [],
      },
    ],
  };
}

describe("globeVisualization.issues", () => {
  it("READY EXTRACTIVE_FALLBACK summary와 ROOT background를 화면 데이터에 유지한다", () => {
    const mapped = mapCountryIssueFeedToCountryIssueData(
      createFeed("EXTRACTIVE_FALLBACK"),
    );

    expect(mapped.issues[0].summary).toBe("기사 기반 요약입니다.");
    expect(mapped.issues[0].background).toBe(
      "시장 관심 확대 - 배경\n관련 보도가 이어지고 있어요.",
    );
  });

  it("EMPTY_FALLBACK은 표시 가능한 요약과 배경으로 매핑하지 않는다", () => {
    const mapped = mapCountryIssueFeedToCountryIssueData(
      createFeed("EMPTY_FALLBACK"),
    );

    expect(mapped.issues[0].summary).toBe("");
    expect(mapped.issues[0].background).toBeUndefined();
  });
});
