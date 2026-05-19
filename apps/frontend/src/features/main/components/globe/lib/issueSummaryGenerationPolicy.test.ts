import { describe, expect, it } from "vitest";
import type {
  ArticleSummaryData,
  IssueSummaryStatusData,
} from "@/features/main/components/globe/lib/globe.types";
import {
  PENDING_SUMMARY_TEXT,
  hasReadyStoredSummary,
  shouldRequestIssueSummaryGeneration,
} from "@/features/main/components/globe/lib/issueSummaryGenerationPolicy";

type SummaryGenerationTargetFixture = {
  summary?: string | null;
  background?: string;
  summaryArticles?: ArticleSummaryData[];
  summaryStatus?: IssueSummaryStatusData | null;
};

function status(
  value: string,
  fallbackType: IssueSummaryStatusData["fallbackType"] = null,
  sourceArticleCount = 1,
): IssueSummaryStatusData {
  return {
    status: value,
    fallbackType,
    sourceArticleCount,
    usedArticleCount: sourceArticleCount > 0 ? 1 : 0,
  };
}

function target(
  summaryStatus?: IssueSummaryStatusData | null,
): SummaryGenerationTargetFixture {
  return {
    summary: summaryStatus?.status === "READY" ? "저장된 요약" : "",
    background: "저장된 배경",
    summaryArticles: [],
    summaryStatus,
  };
}

describe("issueSummaryGenerationPolicy", () => {
  it("PENDING 상태에서만 요약 생성을 요청한다", () => {
    expect(
      shouldRequestIssueSummaryGeneration(target(status("PENDING")), true),
    ).toBe(true);
    expect(
      shouldRequestIssueSummaryGeneration(target(status("PROCESSING")), true),
    ).toBe(false);
    expect(
      shouldRequestIssueSummaryGeneration(target(status("FAILED")), true),
    ).toBe(false);
    expect(
      shouldRequestIssueSummaryGeneration(
        target(status("SKIPPED", "EMPTY_FALLBACK", 0)),
        true,
      ),
    ).toBe(false);
  });

  it("READY NORMAL과 READY EXTRACTIVE_FALLBACK은 자동 재요청하지 않는다", () => {
    expect(
      shouldRequestIssueSummaryGeneration(
        target(status("READY", "NORMAL")),
        true,
      ),
    ).toBe(false);
    expect(
      shouldRequestIssueSummaryGeneration(
        target(status("READY", "EXTRACTIVE_FALLBACK")),
        true,
      ),
    ).toBe(false);
  });

  it("EMPTY_FALLBACK과 근거 기사 0개 상태는 자동 재요청하지 않는다", () => {
    expect(
      shouldRequestIssueSummaryGeneration(
        target(status("READY", "EMPTY_FALLBACK", 0)),
        true,
      ),
    ).toBe(false);
    expect(
      shouldRequestIssueSummaryGeneration(
        target(status("PENDING", null, 0)),
        true,
      ),
    ).toBe(false);
  });

  it("relevance source not found 실패는 자동 재요청하지 않는다", () => {
    expect(
      shouldRequestIssueSummaryGeneration(
        {
          ...target(status("PENDING")),
          summaryStatus: {
            ...status("PENDING"),
            failureReason: "ISSUE_SUMMARY_RELEVANT_SOURCE_NOT_FOUND",
          },
        },
        false,
      ),
    ).toBe(false);
  });

  it("상태가 없는 과거 데이터는 기존 저장 요약과 기사 근거가 있으면 캐시로 재사용한다", () => {
    const legacyTarget = {
      summary: "저장된 요약",
      background: "저장된 배경",
      summaryArticles: [{} as ArticleSummaryData],
      summaryStatus: null,
    };

    expect(hasReadyStoredSummary(legacyTarget, true)).toBe(true);
    expect(shouldRequestIssueSummaryGeneration(legacyTarget, true)).toBe(false);
  });

  it("상태가 없는 과거 데이터라도 준비 중 문구만 있으면 생성을 요청한다", () => {
    const legacyPendingTarget = {
      summary: PENDING_SUMMARY_TEXT,
      background: "",
      summaryArticles: [],
      summaryStatus: null,
    };

    expect(hasReadyStoredSummary(legacyPendingTarget, false)).toBe(false);
    expect(
      shouldRequestIssueSummaryGeneration(legacyPendingTarget, false),
    ).toBe(true);
  });
  it("AI transient failure can be retried when source articles exist", () => {
    expect(
      shouldRequestIssueSummaryGeneration(
        {
          ...target(status("FAILED")),
          summaryStatus: {
            ...status("FAILED"),
            failureReason: "AI-503",
          },
        },
        false,
      ),
    ).toBe(true);
  });
});
