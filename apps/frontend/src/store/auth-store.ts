import { create } from "zustand";

export type UserRole = "USER" | "ADMIN";
export type AuthStatus = "guest" | "social_authed_new" | "member";
export type SignupStep = 1 | 2 | 3;

export type SignupProfile = {
  aiAnswer: string;
  job: string;
  interests: string[];
};

export type AuthState = {
  userId: string | null;
  userRole: UserRole | null;
  isLoggedIn: boolean;
  authStatus: AuthStatus;
  pendingSignupUserId: string | null;
  signupStep: SignupStep;
  signupProfile: SignupProfile;
  login: (payload: { userId: string; userRole: UserRole }) => void;
  startSignup: (payload: { userId: string }) => void;
  nextSignupStep: () => void;
  prevSignupStep: () => void;
  updateSignupProfile: (payload: Partial<SignupProfile>) => void;
  completeSignup: () => void;
  resetSignup: () => void;
  logout: () => void;
  setAuth: (payload: { userId: string | null; userRole: UserRole | null }) => void;
};

const initialSignupProfile: SignupProfile = {
  aiAnswer: "",
  job: "",
  interests: [],
};

export const initialAuthState = {
  userId: null,
  userRole: null,
  isLoggedIn: false,
  authStatus: "guest" as AuthStatus,
  pendingSignupUserId: null,
  signupStep: 1 as SignupStep,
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
      signupStep: 1,
      signupProfile: initialSignupProfile,
    }),
  startSignup: ({ userId }) =>
    set({
      userId: null,
      userRole: null,
      isLoggedIn: false,
      authStatus: "social_authed_new",
      pendingSignupUserId: userId,
      signupStep: 1,
      signupProfile: initialSignupProfile,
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
        signupStep: 1 as SignupStep,
        signupProfile: state.signupProfile,
      };
    }),
  resetSignup: () =>
    set({
      authStatus: "guest",
      pendingSignupUserId: null,
      signupStep: 1,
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
      signupStep: 1,
      signupProfile: initialSignupProfile,
    }),
}));
