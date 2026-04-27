import { create } from "zustand";
import type { SignupStep } from "@/store/auth-store";

export type ActiveModal =
  | "none"
  | "login"
  | "signup_step1"
  | "signup_step2"
  | "signup_step3"
  | "mypage";
export type InfoModalType =
  | "world_top_issues"
  | "personalized_issues"
  | "weather";
export type InfoModalPayload = {
  weatherLocationName?: string | null;
};
export type RightPanelMode = "issue" | "subissue";
export type InfoModalState = {
  open: boolean;
  type: InfoModalType | null;
  payload: InfoModalPayload | null;
};

export type PendingIssueFocus = {
  countryId: string;
  issueId: string;
};

export type PendingCountryFocus = {
  countryId: string;
};

export type RightPanelState = {
  open: boolean;
  countryId: string | null;
  issueId: string | null;
  subIssueId: string | null;
  mode: RightPanelMode;
};

type UiState = {
  activeModal: ActiveModal;
  infoModal: InfoModalState;
  pendingIssueFocus: PendingIssueFocus | null;
  pendingCountryFocus: PendingCountryFocus | null;
  rightPanel: RightPanelState;
  setActiveModal: (modal: ActiveModal) => void;
  closeModal: () => void;
  openInfoModal: (type: InfoModalType, payload?: InfoModalPayload) => void;
  closeInfoModal: () => void;
  requestCountryFocus: (payload: PendingCountryFocus) => void;
  clearPendingCountryFocus: () => void;
  requestIssueFocus: (payload: PendingIssueFocus) => void;
  clearPendingIssueFocus: () => void;
  openLoginModal: () => void;
  openMyPageModal: () => void;
  openSignupStepModal: (step: SignupStep) => void;
  setRightPanelCountry: (countryId: string | null) => void;
  openIssueRightPanel: (payload: {
    countryId: string;
    issueId: string;
  }) => void;
  openSubIssueRightPanel: (payload: {
    countryId: string;
    issueId: string;
    subIssueId: string;
  }) => void;
  closeRightPanel: () => void;
};

const initialRightPanel: RightPanelState = {
  open: false,
  countryId: null,
  issueId: null,
  subIssueId: null,
  mode: "issue",
};

const initialInfoModal: InfoModalState = {
  open: false,
  type: null,
  payload: null,
};

const toSignupModal = (step: SignupStep): ActiveModal => {
  if (step === 2) return "signup_step2";
  if (step === 3) return "signup_step3";
  return "signup_step1";
};

function normalizeInfoModalPayload(
  payload?: InfoModalPayload,
): InfoModalPayload | null {
  const weatherLocationName = payload?.weatherLocationName?.trim() || null;

  if (!weatherLocationName) {
    return null;
  }

  return {
    weatherLocationName,
  };
}

function isSameInfoModalPayload(
  current: InfoModalPayload | null,
  next: InfoModalPayload | null,
) {
  return (
    (current?.weatherLocationName ?? null) ===
    (next?.weatherLocationName ?? null)
  );
}

export const useUiStore = create<UiState>((set) => ({
  activeModal: "none",
  infoModal: initialInfoModal,
  pendingIssueFocus: null,
  pendingCountryFocus: null,
  rightPanel: initialRightPanel,
  setActiveModal: (modal) => set({ activeModal: modal }),
  closeModal: () => set({ activeModal: "none" }),
  openInfoModal: (type, payload) =>
    set((state) => {
      const normalizedPayload = normalizeInfoModalPayload(payload);

      if (
        state.infoModal.open &&
        state.infoModal.type === type &&
        isSameInfoModalPayload(state.infoModal.payload, normalizedPayload)
      ) {
        return state;
      }
      return {
        infoModal: {
          open: true,
          type,
          payload: normalizedPayload,
        },
      };
    }),
  closeInfoModal: () =>
    set((state) => {
      if (!state.infoModal.open && state.infoModal.type === null) {
        return state;
      }
      return {
        infoModal: initialInfoModal,
      };
    }),
  requestCountryFocus: (payload) =>
    set({
      pendingCountryFocus: payload,
    }),
  clearPendingCountryFocus: () =>
    set((state) => {
      if (state.pendingCountryFocus === null) {
        return state;
      }
      return {
        pendingCountryFocus: null,
      };
    }),
  requestIssueFocus: (payload) =>
    set({
      pendingIssueFocus: payload,
    }),
  clearPendingIssueFocus: () =>
    set((state) => {
      if (state.pendingIssueFocus === null) {
        return state;
      }
      return {
        pendingIssueFocus: null,
      };
    }),
  openLoginModal: () => set({ activeModal: "login" }),
  openMyPageModal: () => set({ activeModal: "mypage" }),
  openSignupStepModal: (step) => set({ activeModal: toSignupModal(step) }),
  setRightPanelCountry: (countryId) =>
    set((state) => {
      if (state.rightPanel.countryId === countryId && !state.rightPanel.open)
        return state;
      return {
        rightPanel: {
          ...state.rightPanel,
          open: false,
          countryId,
          issueId: null,
          subIssueId: null,
          mode: "issue",
        },
      };
    }),
  openIssueRightPanel: ({ countryId, issueId }) =>
    set((state) => {
      const current = state.rightPanel;
      if (
        current.open &&
        current.countryId === countryId &&
        current.issueId === issueId &&
        current.subIssueId === null &&
        current.mode === "issue"
      ) {
        return state;
      }
      return {
        rightPanel: {
          open: true,
          countryId,
          issueId,
          subIssueId: null,
          mode: "issue",
        },
      };
    }),
  openSubIssueRightPanel: ({ countryId, issueId, subIssueId }) =>
    set((state) => {
      const current = state.rightPanel;
      if (
        current.open &&
        current.countryId === countryId &&
        current.issueId === issueId &&
        current.subIssueId === subIssueId &&
        current.mode === "subissue"
      ) {
        return state;
      }
      return {
        rightPanel: {
          open: true,
          countryId,
          issueId,
          subIssueId,
          mode: "subissue",
        },
      };
    }),
  closeRightPanel: () =>
    set((state) => {
      if (
        !state.rightPanel.open &&
        state.rightPanel.issueId === null &&
        state.rightPanel.subIssueId === null
      ) {
        return state;
      }
      return {
        rightPanel: {
          ...state.rightPanel,
          open: false,
          issueId: null,
          subIssueId: null,
          mode: "issue",
        },
      };
    }),
}));

export const isSignupModalActive = (modal: ActiveModal) =>
  modal === "signup_step1" ||
  modal === "signup_step2" ||
  modal === "signup_step3";
