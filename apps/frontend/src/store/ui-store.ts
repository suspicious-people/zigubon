import { create } from "zustand";
import type { SignupStep } from "@/store/auth-store";

export type ActiveModal =
  | "none"
  | "login"
  | "signup_step1"
  | "signup_step2"
  | "signup_step3"
  | "mypage";
export type RightPanelMode = "issue" | "subissue";

export type RightPanelState = {
  open: boolean;
  countryId: string | null;
  issueId: string | null;
  subIssueId: string | null;
  mode: RightPanelMode;
};

type UiState = {
  activeModal: ActiveModal;
  rightPanel: RightPanelState;
  setActiveModal: (modal: ActiveModal) => void;
  closeModal: () => void;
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

const toSignupModal = (step: SignupStep): ActiveModal => {
  if (step === 2) return "signup_step2";
  if (step === 3) return "signup_step3";
  return "signup_step1";
};

export const useUiStore = create<UiState>((set) => ({
  activeModal: "none",
  rightPanel: initialRightPanel,
  setActiveModal: (modal) => set({ activeModal: modal }),
  closeModal: () => set({ activeModal: "none" }),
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
