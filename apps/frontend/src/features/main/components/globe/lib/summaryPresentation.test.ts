import { describe, expect, it } from "vitest";
import {
  buildSummaryKeywordBadges,
  getSummaryPreview,
  getSummaryDisplayPriority,
  getSummaryTypeLabel,
  isDisplayableSummaryStatus,
  sortSummaryReadyItemsForPanel,
} from "@/features/main/components/globe/lib/summaryPresentation";
import type { IssueSummaryStatusData } from "@/features/main/components/globe/lib/globe.types";

type TestItem = {
  id: string;
  summaryStatus: IssueSummaryStatusData;
};

function createItem(
  id: string,
  status: string,
  fallbackType: IssueSummaryStatusData["fallbackType"],
): TestItem {
  return {
    id,
    summaryStatus: {
      status,
      fallbackType,
      sourceArticleCount: status === "SKIPPED" ? 0 : 1,
      usedArticleCount: status === "SKIPPED" ? 0 : 1,
    },
  };
}

describe("summaryPresentation", () => {
  it("prefers phrase highlights before single-word keywords", () => {
    expect(
      buildSummaryKeywordBadges({
        issueTitle: "알힐랄 신임 단장 감독 인사",
        parentIssueTitle: null,
        countryName: null,
      }),
    ).toEqual(["알힐랄 신임 단장", "알힐랄", "신임", "단장", "감독"]);
  });

  it("요약 상태에 따라 패널 표시용 우선순위를 계산한다", () => {
    expect(
      getSummaryDisplayPriority(
        createItem("a", "READY", "NORMAL").summaryStatus,
      ),
    ).toBe(0);
    expect(
      getSummaryDisplayPriority(
        createItem("b", "READY", "EXTRACTIVE_FALLBACK").summaryStatus,
      ),
    ).toBe(1);
    expect(
      getSummaryDisplayPriority(createItem("c", "PENDING", null).summaryStatus),
    ).toBe(2);
    expect(
      getSummaryDisplayPriority(
        createItem("d", "READY", "EMPTY_FALLBACK").summaryStatus,
      ),
    ).toBe(3);
  });

  it("표시 가능한 READY fallback에만 기사 기반 라벨을 붙인다", () => {
    expect(
      getSummaryTypeLabel(
        createItem("ready", "READY", "EXTRACTIVE_FALLBACK").summaryStatus,
      ),
    ).toBe("기사 기반 간단 요약");
    expect(
      getSummaryTypeLabel(
        createItem("failed", "FAILED", "EXTRACTIVE_FALLBACK").summaryStatus,
      ),
    ).toBe("요약 확인 필요");
  });

  it("READY NORMAL과 READY EXTRACTIVE_FALLBACK만 표시 가능한 요약으로 본다", () => {
    expect(
      isDisplayableSummaryStatus(
        createItem("normal", "READY", "NORMAL").summaryStatus,
      ),
    ).toBe(true);
    expect(
      isDisplayableSummaryStatus(
        createItem("extractive", "READY", "EXTRACTIVE_FALLBACK").summaryStatus,
      ),
    ).toBe(true);
    expect(
      isDisplayableSummaryStatus(
        createItem("empty", "READY", "EMPTY_FALLBACK").summaryStatus,
      ),
    ).toBe(false);
    expect(
      isDisplayableSummaryStatus(
        createItem("failed", "FAILED", "EXTRACTIVE_FALLBACK").summaryStatus,
      ),
    ).toBe(false);
  });

  it("표시 가능한 요약을 앞에 두고 같은 그룹 안 기존 순서를 유지한다", () => {
    const items = [
      createItem("pending-1", "PENDING", null),
      createItem("normal-1", "READY", "NORMAL"),
      createItem("failed-1", "FAILED", null),
      createItem("extractive-1", "READY", "EXTRACTIVE_FALLBACK"),
      createItem("processing-1", "PROCESSING", null),
      createItem("normal-2", "READY", "NORMAL"),
      createItem("empty-1", "READY", "EMPTY_FALLBACK"),
      createItem("skipped-1", "SKIPPED", "EMPTY_FALLBACK"),
    ];

    expect(sortSummaryReadyItemsForPanel(items).map((item) => item.id)).toEqual(
      [
        "normal-1",
        "normal-2",
        "extractive-1",
        "pending-1",
        "processing-1",
        "failed-1",
        "empty-1",
        "skipped-1",
      ],
    );
  });

  it("요약이 2문장이면 첫 문장만 preview로 선택한다", () => {
    const preview = getSummaryPreview(
      "국민배당금 구상을 두고 정치권 공방이 커지고 있어요. 대통령 측은 초과세수 검토 취지였다고 설명했습니다.",
    );

    expect(preview.previewSentences).toEqual([
      "국민배당금 구상을 두고 정치권 공방이 커지고 있어요.",
    ]);
    expect(preview.hiddenSentences).toEqual([
      "대통령 측은 초과세수 검토 취지였다고 설명했습니다.",
    ]);
    expect(preview.fullSentences).toHaveLength(2);
    expect(preview.hasMore).toBe(true);
  });

  it("요약이 3문장이면 첫 문장과 마지막 문장만 preview로 선택한다", () => {
    const preview = getSummaryPreview(
      "첫 문장은 핵심 사건을 설명합니다. 가운데 문장은 세부 반응을 다룹니다. 마지막 문장은 현재 쟁점을 정리합니다.",
    );

    expect(preview.previewSentences).toEqual([
      "첫 문장은 핵심 사건을 설명합니다.",
      "마지막 문장은 현재 쟁점을 정리합니다.",
    ]);
    expect(preview.hiddenSentences).toEqual([
      "가운데 문장은 세부 반응을 다룹니다.",
    ]);
    expect(preview.fullSentences).toHaveLength(3);
    expect(preview.hasMore).toBe(true);
  });

  it("요약이 4문장 이상이면 중간 문장들을 상세보기로 보낸다", () => {
    const preview = getSummaryPreview(
      "첫 문장은 주제를 설명합니다. 둘째 문장은 배경을 보탭니다. 셋째 문장은 반응을 전합니다. 마지막 문장은 현재 상황을 정리합니다.",
    );

    expect(preview.previewSentences).toEqual([
      "첫 문장은 주제를 설명합니다.",
      "마지막 문장은 현재 상황을 정리합니다.",
    ]);
    expect(preview.hiddenSentences).toEqual([
      "둘째 문장은 배경을 보탭니다.",
      "셋째 문장은 반응을 전합니다.",
    ]);
    expect(preview.hasMore).toBe(true);
  });

  it("긴 preview 문장은 재작성하지 않고 말줄임만 적용한다", () => {
    const longSentence =
      "김용범 정책실장의 국민배당금 구상을 두고 보수권 인사들이 강하게 반발하면서 정치권 공방이 이어지고 있고, 대통령 측은 발언 취지가 초과세수 검토였다고 설명하고 있다는 내용입니다.";
    const preview = getSummaryPreview(longSentence);

    expect(preview.previewSentences[0]).toMatch(/\.\.\.$/);
    expect(
      longSentence.startsWith(preview.previewSentences[0].slice(0, -3)),
    ).toBe(true);
    expect(preview.fullSentences).toEqual([longSentence]);
    expect(preview.hasMore).toBe(true);
  });

  it("drops punctuation-only fragments from detailed summary sentences", () => {
    const preview = getSummaryPreview(
      "조정 절차는 19일까지.. 다음 회의가 이어집니다.",
    );

    expect(preview.fullSentences).toEqual([
      "조정 절차는 19일까지.",
      "다음 회의가 이어집니다.",
    ]);
  });

  it("uses title keywords when AI keywords are empty", () => {
    expect(
      buildSummaryKeywordBadges({
        issueTitle: "일본 추경 예산 편성 검토",
        parentIssueTitle: null,
        countryName: "일본",
        keywords: [],
      }),
    ).toEqual(["일본", "일본 추경 예산", "추경", "예산", "편성"]);
  });
});
