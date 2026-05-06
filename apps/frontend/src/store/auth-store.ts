import { create } from "zustand";

export type UserRole = "USER" | "ADMIN";
export type AuthStatus = "guest" | "social_authed_new" | "member";
export type SignupStep = 1 | 2 | 3;
export type SocialProvider = "google" | "kakao" | "naver";
export type OnboardingMode = "ai" | "guided";
export type ExplanationLevel = "EASY" | "GENERAL";

export type SignupProfile = {
  aiAnswer: string;
  explanationLevel: ExplanationLevel;
  job: string;
  interests: string[];
  careerStatus: string;
  roleCategoryCodes: string[];
  industryCategoryCodes: string[];
  interestTopicCodes: string[];
  assetTopicCodes: string[];
};

export type AuthState = {
  userId: string | null;
  userRole: UserRole | null;
  isLoggedIn: boolean;
  authStatus: AuthStatus;
  pendingSignupUserId: string | null;
  pendingSignupProvider: SocialProvider | null;
  signupStep: SignupStep;
  linkedProvider: SocialProvider | null;
  hasSignupLinkDecision: boolean;
  onboardingMode: OnboardingMode | null;
  signupProfile: SignupProfile;
  login: (payload: { userId: string; userRole: UserRole }) => void;
  startSignup: (payload: { userId: string; provider: SocialProvider }) => void;
  chooseSignupLink: (provider: SocialProvider | null) => void;
  setOnboardingMode: (mode: OnboardingMode | null) => void;
  nextSignupStep: () => void;
  prevSignupStep: () => void;
  updateSignupProfile: (payload: Partial<SignupProfile>) => void;
  completeSignup: () => void;
  resetSignup: () => void;
  logout: () => void;
  setAuth: (payload: {
    userId: string | null;
    userRole: UserRole | null;
  }) => void;
};

const initialSignupProfile: SignupProfile = {
  aiAnswer: "",
  explanationLevel: "GENERAL",
  job: "",
  interests: [],
  careerStatus: "",
  roleCategoryCodes: [],
  industryCategoryCodes: [],
  interestTopicCodes: [],
  assetTopicCodes: [],
};

export const initialAuthState = {
  userId: null,
  userRole: null,
  isLoggedIn: false,
  authStatus: "guest" as AuthStatus,
  pendingSignupUserId: null,
  pendingSignupProvider: null as SocialProvider | null,
  signupStep: 1 as SignupStep,
  linkedProvider: null as SocialProvider | null,
  hasSignupLinkDecision: false,
  onboardingMode: null as OnboardingMode | null,
  signupProfile: initialSignupProfile,
} as const;

export const useAuthStore = create<AuthState>((set) => ({
  ...initialAuthState,
  login: ({ userId, userRole }) =>
    set({
      userId,
      userRole,
      isLoggedIn: true,
      authStatus: "member",
      pendingSignupUserId: null,
      pendingSignupProvider: null,
      signupStep: 1,
      linkedProvider: null,
      hasSignupLinkDecision: false,
      onboardingMode: null,
      signupProfile: initialSignupProfile,
    }),
  startSignup: ({ userId, provider }) =>
    set({
      userId: null,
      userRole: null,
      isLoggedIn: false,
      authStatus: "social_authed_new",
      pendingSignupUserId: userId,
      pendingSignupProvider: provider,
      signupStep: 1,
      linkedProvider: null,
      hasSignupLinkDecision: false,
      onboardingMode: null,
      signupProfile: initialSignupProfile,
    }),
  chooseSignupLink: (provider) =>
    set({
      linkedProvider: provider,
      hasSignupLinkDecision: true,
    }),
  setOnboardingMode: (mode) =>
    set({
      onboardingMode: mode,
    }),
  nextSignupStep: () =>
    set((state) => ({
      signupStep: Math.min(3, state.signupStep + 1) as SignupStep,
    })),
  prevSignupStep: () =>
    set((state) => ({
      signupStep: Math.max(1, state.signupStep - 1) as SignupStep,
    })),
  updateSignupProfile: (payload) =>
    set((state) => ({
      signupProfile: {
        ...state.signupProfile,
        ...payload,
      },
    })),
  completeSignup: () =>
    set((state) => {
      const resolvedUserId = state.pendingSignupUserId ?? "new_signup_user";
      return {
        userId: resolvedUserId,
        userRole: "USER" as UserRole,
        isLoggedIn: true,
        authStatus: "member" as AuthStatus,
        pendingSignupUserId: null,
        pendingSignupProvider: null,
        signupStep: 1 as SignupStep,
        linkedProvider: null,
        hasSignupLinkDecision: false,
        onboardingMode: null,
        signupProfile: state.signupProfile,
      };
    }),
  resetSignup: () =>
    set({
      authStatus: "guest",
      pendingSignupUserId: null,
      pendingSignupProvider: null,
      signupStep: 1,
      linkedProvider: null,
      hasSignupLinkDecision: false,
      onboardingMode: null,
      signupProfile: initialSignupProfile,
    }),
  logout: () =>
    set({
      ...initialAuthState,
    }),
  setAuth: ({ userId, userRole }) =>
    set({
      userId,
      userRole,
      isLoggedIn: Boolean(userId),
      authStatus: userId ? "member" : "guest",
      pendingSignupUserId: null,
      pendingSignupProvider: null,
      signupStep: 1,
      linkedProvider: null,
      hasSignupLinkDecision: false,
      onboardingMode: null,
      signupProfile: initialSignupProfile,
    }),
}));
