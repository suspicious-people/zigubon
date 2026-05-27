import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type {
  CountryIssueData,
  RelatedCountryData,
} from "@/features/main/components/globe/lib/globe.types";
import type { IssueDetailSummary } from "@/features/issue/types";

export type CountryIssueRequestStatus =
  | "idle"
  | "loading"
  | "success"
  | "error";

export type IssueState = {
  selectedIssueId: string | null;
  countryIssueByIso: Record<string, CountryIssueData>;
  countryIssueFetchedAtByIso: Record<string, number>;
  countryIssueQueryKeyByIso: Record<string, string>;
  countryIssueByQueryKey: Record<string, CountryIssueData>;
  countryIssueFetchedAtByQueryKey: Record<string, number>;
  countryIssueRequestStatusByIso: Record<string, CountryIssueRequestStatus>;
  setSelectedIssueId: (issueId: string | null) => void;
  markCountryIssueLoading: (countryCode: string) => void;
  markCountryIssueError: (countryCode: string) => void;
  setCountryIssueData: (
    countryCode: string,
    data: CountryIssueData,
    status?: CountryIssueRequestStatus,
    queryKey?: string,
  ) => void;
  setIssueRelatedCountries: (
    countryCode: string,
    issueId: string,
    relatedCountries: RelatedCountryData[],
  ) => void;
  setIssueDetailData: (
    countryCode: string,
    issueId: string,
    detail: {
      summary?: IssueDetailSummary | null;
      relatedCountries?: RelatedCountryData[];
    },
  ) => void;
  clearIssueCache: () => void;
};

export const initialIssueState = {
  selectedIssueId: null,
  countryIssueByIso: {},
  countryIssueFetchedAtByIso: {},
  countryIssueQueryKeyByIso: {},
  countryIssueByQueryKey: {},
  countryIssueFetchedAtByQueryKey: {},
  countryIssueRequestStatusByIso: {},
} satisfies Pick<
  IssueState,
  | "selectedIssueId"
  | "countryIssueByIso"
  | "countryIssueFetchedAtByIso"
  | "countryIssueQueryKeyByIso"
  | "countryIssueByQueryKey"
  | "countryIssueFetchedAtByQueryKey"
  | "countryIssueRequestStatusByIso"
>;

function normalizeCountryCode(countryCode: string) {
  return countryCode.trim().toUpperCase();
}

function isDisplayableReadySummary(
  summary: IssueDetailSummary | null | undefined,
) {
  const fallbackType = summary?.fallbackType?.trim().toUpperCase() ?? "NORMAL";

  return (
    summary?.status?.trim().toUpperCase() === "READY" &&
    (fallbackType === "NORMAL" || fallbackType === "EXTRACTIVE_FALLBACK")
  );
}

function isDisplayableReadySummaryStatus(
  summaryStatus:
    | CountryIssueData["issues"][number]["summaryStatus"]
    | null
    | undefined,
) {
  const fallbackType =
    summaryStatus?.fallbackType?.trim().toUpperCase() ?? "NORMAL";

  return (
    summaryStatus?.status?.trim().toUpperCase() === "READY" &&
    (fallbackType === "NORMAL" || fallbackType === "EXTRACTIVE_FALLBACK")
  );
}

function hasText(value: string | null | undefined) {
  return Boolean(value?.trim());
}

function mergeSummaryFields<
  T extends {
    summary?: string | null;
    detail?: string | null;
    background?: string;
    summaryStatus?: CountryIssueData["issues"][number]["summaryStatus"];
  },
>(existingItem: T | undefined, incomingItem: T): T {
  if (!existingItem) return incomingItem;

  const shouldPreserveSummary =
    !hasText(incomingItem.summary) &&
    hasText(existingItem.summary) &&
    isDisplayableReadySummaryStatus(incomingItem.summaryStatus);

  if (!shouldPreserveSummary) {
    return incomingItem;
  }

  return {
    ...incomingItem,
    summary: existingItem.summary,
    ...("detail" in incomingItem
      ? { detail: existingItem.detail ?? existingItem.summary }
      : {}),
    ...(!hasText(incomingItem.background) && hasText(existingItem.background)
      ? { background: existingItem.background }
      : {}),
  };
}

function mergeCountryIssueData(
  existingData: CountryIssueData | undefined,
  incomingData: CountryIssueData,
): CountryIssueData {
  if (!existingData) return incomingData;

  const existingIssueById = new Map(
    existingData.issues.map((issue) => [issue.id, issue]),
  );

  return {
    ...incomingData,
    issues: incomingData.issues.map((incomingIssue) => {
      const existingIssue = existingIssueById.get(incomingIssue.id);
      const existingSubIssueById = new Map(
        existingIssue?.subIssues.map((subIssue) => [subIssue.id, subIssue]) ??
          [],
      );
      const mergedIssue = mergeSummaryFields(existingIssue, incomingIssue);

      return {
        ...mergedIssue,
        subIssues: incomingIssue.subIssues.map((incomingSubIssue) =>
          mergeSummaryFields(
            existingSubIssueById.get(incomingSubIssue.id),
            incomingSubIssue,
          ),
        ),
      };
    }),
  };
}

function toPersistedCountryIssueOverview(data: CountryIssueData) {
  return {
    countryOverview: data.countryOverview,
    issues: data.issues.slice(0, 10).map((issue) => ({
      id: issue.id,
      title: issue.title,
      summary: "",
      firstDetectedAt: issue.firstDetectedAt ?? null,
      lastDetectedAt: issue.lastDetectedAt ?? null,
      summaryStatus: issue.summaryStatus ?? null,
      hotScore: issue.hotScore,
      relatedCountries: [],
      summaryArticles: [],
      subIssues: [],
    })),
    pipelineRun: data.pipelineRun ?? null,
    issueFeedStatus: data.issueFeedStatus,
    feedScope: "overview" as const,
  };
}

function toPersistedCountryIssueByIso(
  countryIssueByIso: IssueState["countryIssueByIso"],
) {
  return Object.fromEntries(
    Object.entries(countryIssueByIso).map(([countryCode, data]) => [
      countryCode,
      toPersistedCountryIssueOverview(data),
    ]),
  );
}

export const useIssueStore = create<IssueState>()(
  persist(
    (set) => ({
      ...initialIssueState,
      setSelectedIssueId: (issueId) =>
        set({
          selectedIssueId: issueId,
        }),
      markCountryIssueLoading: (countryCode) => {
        const normalizedCountryCode = normalizeCountryCode(countryCode);
        if (!normalizedCountryCode) return;

        set((state) => ({
          countryIssueRequestStatusByIso: {
            ...state.countryIssueRequestStatusByIso,
            [normalizedCountryCode]: "loading",
          },
        }));
      },
      markCountryIssueError: (countryCode) => {
        const normalizedCountryCode = normalizeCountryCode(countryCode);
        if (!normalizedCountryCode) return;

        set((state) => ({
          countryIssueRequestStatusByIso: {
            ...state.countryIssueRequestStatusByIso,
            [normalizedCountryCode]: "error",
          },
        }));
      },
      setCountryIssueData: (
        countryCode,
        data,
        status = "success",
        queryKey,
      ) => {
        const normalizedCountryCode = normalizeCountryCode(countryCode);
        if (!normalizedCountryCode) return;

        set((state) => {
          const now = Date.now();
          const existingData = queryKey
            ? state.countryIssueByQueryKey[queryKey]
            : state.countryIssueByIso[normalizedCountryCode];
          const mergedData =
            data.feedScope === "overview" &&
            existingData?.feedScope === "detail"
              ? existingData
              : mergeCountryIssueData(existingData, data);

          return {
            countryIssueByIso: {
              ...state.countryIssueByIso,
              [normalizedCountryCode]: mergedData,
            },
            countryIssueFetchedAtByIso: {
              ...state.countryIssueFetchedAtByIso,
              [normalizedCountryCode]: now,
            },
            countryIssueQueryKeyByIso: {
              ...state.countryIssueQueryKeyByIso,
              ...(queryKey ? { [normalizedCountryCode]: queryKey } : {}),
            },
            countryIssueByQueryKey: {
              ...state.countryIssueByQueryKey,
              ...(queryKey ? { [queryKey]: mergedData } : {}),
            },
            countryIssueFetchedAtByQueryKey: {
              ...state.countryIssueFetchedAtByQueryKey,
              ...(queryKey ? { [queryKey]: now } : {}),
            },
            countryIssueRequestStatusByIso: {
              ...state.countryIssueRequestStatusByIso,
              [normalizedCountryCode]: status,
            },
          };
        });
      },
      setIssueRelatedCountries: (countryCode, issueId, relatedCountries) => {
        const normalizedCountryCode = normalizeCountryCode(countryCode);
        if (!normalizedCountryCode || !issueId) return;

        set((state) => {
          const countryIssueData =
            state.countryIssueByIso[normalizedCountryCode];
          if (!countryIssueData) return state;

          return {
            countryIssueByIso: {
              ...state.countryIssueByIso,
              [normalizedCountryCode]: {
                ...countryIssueData,
                issues: countryIssueData.issues.map((issue) => {
                  if (issue.id === issueId) {
                    return {
                      ...issue,
                      relatedCountries,
                    };
                  }

                  return {
                    ...issue,
                    subIssues: issue.subIssues.map((subIssue) =>
                      subIssue.id === issueId
                        ? {
                            ...subIssue,
                            relatedCountries,
                          }
                        : subIssue,
                    ),
                  };
                }),
              },
            },
          };
        });
      },
      setIssueDetailData: (countryCode, issueId, detail) => {
        const normalizedCountryCode = normalizeCountryCode(countryCode);
        if (!normalizedCountryCode || !issueId) return;

        set((state) => {
          const countryIssueData =
            state.countryIssueByIso[normalizedCountryCode];
          if (!countryIssueData) return state;

          const applyDetailToIssue = <
            T extends {
              id: string;
              summary?: string | null;
              detail?: string | null;
              background?: string;
              keywords?: string[];
              summaryStatus?: CountryIssueData["issues"][number]["summaryStatus"];
              relatedCountries?: RelatedCountryData[];
            },
          >(
            issue: T,
          ): T => {
            if (issue.id !== issueId) {
              return issue;
            }

            const summary = detail.summary;
            const canDisplaySummary = isDisplayableReadySummary(summary);
            const nextSummary = canDisplaySummary
              ? summary?.summary?.trim() || ""
              : "";
            const nextBackground = canDisplaySummary
              ? summary?.background?.trim() || ""
              : "";

            return {
              ...issue,
              ...(summary ? { summary: nextSummary } : {}),
              ...("detail" in issue && nextSummary
                ? { detail: nextSummary }
                : "detail" in issue && summary
                  ? { detail: nextSummary }
                  : {}),
              ...(summary ? { background: nextBackground } : {}),
              ...(summary ? { keywords: summary.keywords ?? [] } : {}),
              ...(summary
                ? {
                    summaryStatus: {
                      status: summary.status,
                      fallbackType: summary.fallbackType ?? null,
                      sourceArticleCount: summary.sourceArticleCount,
                      usedArticleCount: summary.usedArticleCount,
                    },
                  }
                : {}),
              ...(detail.relatedCountries
                ? { relatedCountries: detail.relatedCountries }
                : {}),
            };
          };

          return {
            countryIssueByIso: {
              ...state.countryIssueByIso,
              [normalizedCountryCode]: {
                ...countryIssueData,
                issues: countryIssueData.issues.map((issue) => {
                  const nextIssue = applyDetailToIssue(issue);
                  if (nextIssue.id === issueId) {
                    return nextIssue;
                  }

                  return {
                    ...nextIssue,
                    subIssues: nextIssue.subIssues.map(applyDetailToIssue),
                  };
                }),
              },
            },
          };
        });
      },
      clearIssueCache: () =>
        set({
          countryIssueByIso: {},
          countryIssueFetchedAtByIso: {},
          countryIssueQueryKeyByIso: {},
          countryIssueByQueryKey: {},
          countryIssueFetchedAtByQueryKey: {},
          countryIssueRequestStatusByIso: {},
        }),
    }),
    {
      name: "earthprj-issue-store",
      version: 7,
      storage: createJSONStorage(() => localStorage),
      migrate: (persistedState) => {
        const state = (persistedState ?? {}) as Partial<IssueState>;
        return {
          ...initialIssueState,
          selectedIssueId: state.selectedIssueId ?? null,
          countryIssueByIso: {},
          countryIssueFetchedAtByIso: {},
          countryIssueQueryKeyByIso: {},
          countryIssueByQueryKey: {},
          countryIssueFetchedAtByQueryKey: {},
          countryIssueRequestStatusByIso: {},
        };
      },
      // Persist only the lightweight top-issue overview so first paint can show
      // labels without storing full article, relation, or sub-issue payloads.
      partialize: (state) => ({
        selectedIssueId: state.selectedIssueId,
        countryIssueByIso: toPersistedCountryIssueByIso(
          state.countryIssueByIso,
        ),
      }),
    },
  ),
);
