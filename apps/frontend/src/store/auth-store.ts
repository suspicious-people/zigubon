import { create } from "zustand";

export type UserRole = "USER" | "ADMIN";
export type AuthStatus = "guest" | "social_authed_new" | "member";
export type SignupStep = 1 | 2 | 3;
export type SocialProvider = "google" | "kakao" | "naver";
export type OnboardingMode = "ai" | "guided";

export type SignupProfile = {
  aiAnswer: string;
  ageGroup: string;
  job: string;
  interests: string[];
};

export type AuthState = {
  userId: string | null;
  userRole: UserRole | null;
  accessToken: string | null;
  isLoggedIn: boolean;
  authStatus: AuthStatus;
  pendingSignupUserId: string | null;
  pendingSignupProvider: SocialProvider | null;
  pendingSignupAccessToken: string | null;
  signupStep: SignupStep;
  linkedProvider: SocialProvider | null;
  hasSignupLinkDecision: boolean;
  onboardingMode: OnboardingMode | null;
  signupProfile: SignupProfile;
  login: (payload: {
    userId: string;
    userRole: UserRole;
    accessToken?: string | null;
  }) => void;
  startSignup: (payload: {
    userId: string;
    provider: SocialProvider;
    accessToken?: string | null;
  }) => void;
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
    accessToken?: string | null;
  }) => void;
};

const initialSignupProfile: SignupProfile = {
  aiAnswer: "",
  ageGroup: "",
  job: "",
  interests: [],
};

export const initialAuthState = {
  userId: null,
  userRole: null,
  accessToken: null,
  isLoggedIn: false,
  authStatus: "guest" as AuthStatus,
  pendingSignupUserId: null,
  pendingSignupProvider: null as SocialProvider | null,
  pendingSignupAccessToken: null as string | null,
  signupStep: 1 as SignupStep,
  linkedProvider: null as SocialProvider | null,
  hasSignupLinkDecision: false,
  onboardingMode: null as OnboardingMode | null,
  signupProfile: initialSignupProfile,
} as const;

export const useAuthStore = create<AuthState>((set) => ({
  ...initialAuthState,
  login: ({ userId, userRole, accessToken = null }) =>
    set({
      userId,
      userRole,
      accessToken,
      isLoggedIn: true,
      authStatus: "member",
      pendingSignupUserId: null,
      pendingSignupProvider: null,
      pendingSignupAccessToken: null,
      signupStep: 1,
      linkedProvider: null,
      hasSignupLinkDecision: false,
      onboardingMode: null,
      signupProfile: initialSignupProfile,
    }),
  startSignup: ({ userId, provider, accessToken = null }) =>
    set({
      userId: null,
      userRole: null,
      accessToken: null,
      isLoggedIn: false,
      authStatus: "social_authed_new",
      pendingSignupUserId: userId,
      pendingSignupProvider: provider,
      pendingSignupAccessToken: accessToken,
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
        accessToken: state.pendingSignupAccessToken,
        isLoggedIn: true,
        authStatus: "member" as AuthStatus,
        pendingSignupUserId: null,
        pendingSignupProvider: null,
        pendingSignupAccessToken: null,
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
      pendingSignupAccessToken: null,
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
  setAuth: ({ userId, userRole, accessToken = null }) =>
    set({
      userId,
      userRole,
      accessToken,
      isLoggedIn: Boolean(userId),
      authStatus: userId ? "member" : "guest",
      pendingSignupUserId: null,
      pendingSignupProvider: null,
      pendingSignupAccessToken: null,
      signupStep: 1,
      linkedProvider: null,
      hasSignupLinkDecision: false,
      onboardingMode: null,
      signupProfile: initialSignupProfile,
    }),
}));
