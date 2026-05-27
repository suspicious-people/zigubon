import { afterEach, describe, expect, it, vi } from "vitest";
import type { CountryIssueData } from "@/features/main/components/globe/lib/globe.types";
import type { IssueDetailSummary } from "@/features/issue/types";

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();

  return {
    get length() {
      return data.size;
    },
    clear: vi.fn(() => data.clear()),
    getItem: vi.fn((key: string) => data.get(key) ?? null),
    key: vi.fn((index: number) => Array.from(data.keys())[index] ?? null),
    removeItem: vi.fn((key: string) => {
      data.delete(key);
    }),
    setItem: vi.fn((key: string, value: string) => {
      data.set(key, value);
    }),
  };
}

function createIssueData(): CountryIssueData {
  return {
    countryOverview: "일본 이슈",
    issues: [
      {
        id: "root-1",
        title: "일본 자동차 이슈",
        summary: "",
        subIssues: [],
      },
    ],
    pipelineRun: null,
  };
}

function createSummary(
  fallbackType: IssueDetailSummary["fallbackType"],
): IssueDetailSummary {
  return {
    issueId: "root-1",
    issueType: "ROOT",
    summary: "기사 기반 요약입니다.",
    background: "기사 기반 배경입니다.",
    status: "READY",
    promptVersion: "news-summary-v10",
    model: "extractive-fallback",
    fallbackType,
    sourceArticleCount: fallbackType === "EMPTY_FALLBACK" ? 0 : 1,
    usedArticleCount: fallbackType === "EMPTY_FALLBACK" ? 0 : 1,
  };
}

describe("issue-store", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("detail ensure의 READY EXTRACTIVE_FALLBACK summary와 background를 store에 유지한다", async () => {
    vi.resetModules();
    vi.stubGlobal("localStorage", createMemoryStorage());
    const { useIssueStore } = await import("@/store/issue-store");

    useIssueStore.getState().setCountryIssueData("JPN", createIssueData());
    useIssueStore.getState().setIssueDetailData("JPN", "root-1", {
      summary: createSummary("EXTRACTIVE_FALLBACK"),
    });

    const storedIssue =
      useIssueStore.getState().countryIssueByIso.JPN.issues[0];
    expect(storedIssue.summary).toBe("기사 기반 요약입니다.");
    expect(storedIssue.background).toBe("기사 기반 배경입니다.");
  });

  it("detail ensure의 EMPTY_FALLBACK은 표시 요약으로 store에 유지하지 않는다", async () => {
    vi.resetModules();
    vi.stubGlobal("localStorage", createMemoryStorage());
    const { useIssueStore } = await import("@/store/issue-store");

    useIssueStore.getState().setCountryIssueData("JPN", createIssueData());
    useIssueStore.getState().setIssueDetailData("JPN", "root-1", {
      summary: createSummary("EMPTY_FALLBACK"),
    });

    const storedIssue =
      useIssueStore.getState().countryIssueByIso.JPN.issues[0];
    expect(storedIssue.summary).toBe("");
    expect(storedIssue.background).toBe("");
  });

  it("preserves existing detail summary when a feed refresh only updates article title state", async () => {
    vi.resetModules();
    vi.stubGlobal("localStorage", createMemoryStorage());
    const { useIssueStore } = await import("@/store/issue-store");

    const initialIssueData = createIssueData();
    useIssueStore.getState().setCountryIssueData("JPN", {
      ...initialIssueData,
      issues: [
        {
          ...initialIssueData.issues[0],
          summaryStatus: {
            status: "READY",
            fallbackType: "NORMAL",
            sourceArticleCount: 1,
            usedArticleCount: 1,
          },
          summaryArticles: [
            {
              id: "article-1",
              title: "pending title",
              url: "https://example.com/article-1",
              titleStatus: {
                status: "PENDING",
                displayMessage: "pending",
              },
            },
          ],
        },
      ],
    });
    const detailSummary = createSummary("NORMAL");
    useIssueStore.getState().setIssueDetailData("JPN", "root-1", {
      summary: detailSummary,
    });

    const refreshedIssueData = createIssueData();
    useIssueStore.getState().setCountryIssueData("JPN", {
      ...refreshedIssueData,
      issues: [
        {
          ...refreshedIssueData.issues[0],
          summary: "",
          background: undefined,
          summaryStatus: {
            status: "READY",
            fallbackType: "NORMAL",
            sourceArticleCount: 1,
            usedArticleCount: 1,
          },
          summaryArticles: [
            {
              id: "article-1",
              title: "translated title",
              url: "https://example.com/article-1",
              titleStatus: {
                status: "READY",
                displayMessage: "ready",
              },
            },
          ],
        },
      ],
    });

    const storedIssue =
      useIssueStore.getState().countryIssueByIso.JPN.issues[0];
    expect(storedIssue.summary).toBe(detailSummary.summary);
    expect(storedIssue.background).toBe(detailSummary.background);
    expect(storedIssue.summaryArticles?.[0]?.title).toBe("translated title");
    expect(storedIssue.summaryArticles?.[0]?.titleStatus?.status).toBe(
      "READY",
    );
  });

  it("persists selectedIssueId and only lightweight country issue overviews", async () => {
    vi.resetModules();
    const storage = createMemoryStorage();
    vi.stubGlobal("localStorage", storage);
    const { useIssueStore } = await import("@/store/issue-store");

    useIssueStore.getState().setSelectedIssueId("root-1");
    useIssueStore.getState().setCountryIssueData(
      "JPN",
      {
        ...createIssueData(),
        feedScope: "detail",
        issues: [
          {
            ...createIssueData().issues[0],
            summary: "저장하면 큰 요약",
            background: "저장하면 큰 배경",
            relatedCountries: [
              {
                countryCode: "KOR",
                countryName: "대한민국",
                role: "AFFECTED",
                score: 0.8,
                evidenceArticleCount: 1,
                sourceCount: 1,
                evidenceType: "EXPLICIT",
                articles: [
                  {
                    id: "article-1",
                    title: "관련 기사",
                    url: "https://example.com/article-1",
                  },
                ],
              },
            ],
            summaryArticles: [
              {
                id: "article-2",
                title: "요약 기사",
                url: "https://example.com/article-2",
              },
            ],
            subIssues: [
              {
                id: "sub-1",
                title: "세부 이슈",
                detail: "세부 설명",
              },
            ],
          },
        ],
      },
      "success",
      "JPN:latest",
    );

    expect(useIssueStore.getState().countryIssueByIso.JPN).toBeDefined();
    expect(
      useIssueStore.getState().countryIssueByQueryKey["JPN:latest"],
    ).toBeDefined();

    const persisted = JSON.parse(
      storage.getItem("earthprj-issue-store") ?? "{}",
    ) as {
      state?: {
        selectedIssueId?: string;
        countryIssueByIso?: Record<string, CountryIssueData>;
        countryIssueByQueryKey?: Record<string, CountryIssueData>;
      };
      version?: number;
    };

    const persistedIssue = persisted.state?.countryIssueByIso?.JPN.issues[0];
    expect(persisted.version).toBe(7);
    expect(persisted.state?.selectedIssueId).toBe("root-1");
    expect(persisted.state?.countryIssueByQueryKey).toBeUndefined();
    expect(persisted.state?.countryIssueByIso?.JPN.feedScope).toBe("overview");
    expect(persistedIssue?.id).toBe("root-1");
    expect(persistedIssue?.title).toBe("일본 자동차 이슈");
    expect(persistedIssue?.summary).toBe("");
    expect(persistedIssue?.background).toBeUndefined();
    expect(persistedIssue?.relatedCountries).toEqual([]);
    expect(persistedIssue?.summaryArticles).toEqual([]);
    expect(persistedIssue?.subIssues).toEqual([]);
  });

  it("does not replace a detail feed with an overview feed for the same query", async () => {
    vi.resetModules();
    vi.stubGlobal("localStorage", createMemoryStorage());
    const { useIssueStore } = await import("@/store/issue-store");

    useIssueStore.getState().setCountryIssueData(
      "JPN",
      {
        ...createIssueData(),
        feedScope: "detail",
        issues: [
          {
            ...createIssueData().issues[0],
            summary: "상세 요약",
            subIssues: [
              {
                id: "sub-1",
                title: "세부 이슈",
                detail: "세부 설명",
              },
            ],
          },
        ],
      },
      "success",
      "JPN:latest",
    );

    useIssueStore.getState().setCountryIssueData(
      "JPN",
      {
        ...createIssueData(),
        feedScope: "overview",
        issues: [
          {
            ...createIssueData().issues[0],
            summary: "",
            subIssues: [],
          },
        ],
      },
      "success",
      "JPN:latest",
    );

    const storedIssue =
      useIssueStore.getState().countryIssueByIso.JPN.issues[0];
    expect(storedIssue.summary).toBe("상세 요약");
    expect(storedIssue.subIssues).toHaveLength(1);
    expect(useIssueStore.getState().countryIssueByIso.JPN.feedScope).toBe(
      "detail",
    );
  });
});
