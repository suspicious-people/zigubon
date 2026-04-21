export type AuthState = {
  userId: string | null;
  isLoggedIn: boolean;
};

export const initialAuthState: AuthState = {
  userId: null,
  isLoggedIn: false,
};
