import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { CountryIssueData } from "@/features/main/components/globe/lib/globe.types";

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
  clearIssueCache: () => void;
};

export const initialIssueState = {
  selectedIssueId: null,
  countryIssueByIso: {},
  countryIssueFetchedAtByIso: {},
  countryIssueQueryKeyByIso: {},
  countryIssueRequestStatusByIso: {},
} satisfies Pick<
  IssueState,
  | "selectedIssueId"
  | "countryIssueByIso"
  | "countryIssueFetchedAtByIso"
  | "countryIssueQueryKeyByIso"
  | "countryIssueRequestStatusByIso"
>;

function normalizeCountryCode(countryCode: string) {
  return countryCode.trim().toUpperCase();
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

        set((state) => ({
          countryIssueByIso: {
            ...state.countryIssueByIso,
            [normalizedCountryCode]: data,
          },
          countryIssueFetchedAtByIso: {
            ...state.countryIssueFetchedAtByIso,
            [normalizedCountryCode]: Date.now(),
          },
          countryIssueQueryKeyByIso: {
            ...state.countryIssueQueryKeyByIso,
            ...(queryKey ? { [normalizedCountryCode]: queryKey } : {}),
          },
          countryIssueRequestStatusByIso: {
            ...state.countryIssueRequestStatusByIso,
            [normalizedCountryCode]: status,
          },
        }));
      },
      clearIssueCache: () =>
        set({
          countryIssueByIso: {},
          countryIssueFetchedAtByIso: {},
          countryIssueQueryKeyByIso: {},
          countryIssueRequestStatusByIso: {},
        }),
    }),
    {
      name: "earthprj-issue-store",
      version: 2,
      storage: createJSONStorage(() => localStorage),
      migrate: (persistedState) => {
        const state = (persistedState ?? {}) as Partial<IssueState>;
        return {
          ...initialIssueState,
          selectedIssueId: state.selectedIssueId ?? null,
          countryIssueByIso: state.countryIssueByIso ?? {},
          countryIssueFetchedAtByIso: state.countryIssueFetchedAtByIso ?? {},
          countryIssueQueryKeyByIso: state.countryIssueQueryKeyByIso ?? {},
          countryIssueRequestStatusByIso: {},
        };
      },
      partialize: (state) => ({
        selectedIssueId: state.selectedIssueId,
        countryIssueByIso: state.countryIssueByIso,
        countryIssueFetchedAtByIso: state.countryIssueFetchedAtByIso,
        countryIssueQueryKeyByIso: state.countryIssueQueryKeyByIso,
        countryIssueRequestStatusByIso: {},
      }),
    },
  ),
);
