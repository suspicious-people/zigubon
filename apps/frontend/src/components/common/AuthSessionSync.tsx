"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { API_BASE_URL } from "@/lib/constants";
import { useAuthStore, type UserRole } from "@/store/auth-store";

type AuthMeResponse = {
  userId: string;
  email: string;
  roles: string[];
};

type ApiResponse<T> = {
  success: boolean;
  data: T | null;
  error?: {
    code: string;
    message: string;
  } | null;
};

const USER_ROLE_SET = new Set<UserRole>(["USER", "ADMIN"]);

function resolveUserRole(value: string | null | undefined): UserRole | null {
  if (!value) return null;
  return USER_ROLE_SET.has(value as UserRole) ? (value as UserRole) : null;
}

async function fetchMe() {
  const response = await fetch(`${API_BASE_URL}/api/auth/me`, {
    method: "GET",
    cache: "no-store",
    credentials: "include",
  });
  return response;
}

export default function AuthSessionSync() {
  const pathname = usePathname();
  const setAuth = useAuthStore((state) => state.setAuth);

  useEffect(() => {
    if (pathname.startsWith("/auth/")) {
      return;
    }

    let isActive = true;
    const resetToGuestSafely = () => {
      if (useAuthStore.getState().authStatus === "social_authed_new") {
        return;
      }
      setAuth({ userId: null, userRole: null });
    };

    const syncAuth = async () => {
      try {
        let meResponse = await fetchMe();

        if (meResponse.status === 401) {
          const refreshResponse = await fetch(
            `${API_BASE_URL}/api/auth/refresh`,
            {
              method: "POST",
              credentials: "include",
            },
          );
          if (refreshResponse.ok) {
            meResponse = await fetchMe();
          }
        }

        if (!isActive) return;

        if (!meResponse.ok) {
          resetToGuestSafely();
          return;
        }

        const payload =
          (await meResponse.json()) as ApiResponse<AuthMeResponse>;
        if (!payload.success || !payload.data) {
          resetToGuestSafely();
          return;
        }

        if (useAuthStore.getState().authStatus === "social_authed_new") {
          return;
        }

        const userRole = resolveUserRole(payload.data.roles?.[0]);
        if (!userRole) {
          resetToGuestSafely();
          return;
        }

        setAuth({
          userId: payload.data.userId,
          userRole,
        });
      } catch {
        if (!isActive) return;
        resetToGuestSafely();
      }
    };

    syncAuth();

    return () => {
      isActive = false;
    };
  }, [pathname, setAuth]);

  return null;
}
