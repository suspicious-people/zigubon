"use client";

import { useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/action/button";
import { Card, CardContent } from "@/components/ui/display/card";
import { useAuthStore, type SocialProvider, type UserRole } from "@/store/auth-store";
import { useUiStore } from "@/store/ui-store";
import {
  SOCIAL_LINK_INTENT_STORAGE_KEY,
  type SocialLinkIntent,
} from "@/features/auth/constants";

const SOCIAL_PROVIDER_SET = new Set<SocialProvider>(["google", "kakao", "naver"]);
const USER_ROLE_SET = new Set<UserRole>(["USER", "ADMIN"]);

function isSocialProvider(value: string | null): value is SocialProvider {
  return value !== null && SOCIAL_PROVIDER_SET.has(value as SocialProvider);
}

function isUserRole(value: string | null): value is UserRole {
  return value !== null && USER_ROLE_SET.has(value as UserRole);
}

function SocialCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const login = useAuthStore((state) => state.login);
  const startSignup = useAuthStore((state) => state.startSignup);
  const openSignupStepModal = useUiStore((state) => state.openSignupStepModal);

  const status = searchParams.get("status");
  const provider = searchParams.get("provider");
  const message = searchParams.get("message");
  const userId = searchParams.get("userId");
  const userRole = searchParams.get("userRole");
  const isNewUser = searchParams.get("isNewUser") === "true";

  useEffect(() => {
    if (status !== "success") return;
    if (!isSocialProvider(provider)) return;
    if (!userId || !isUserRole(userRole)) return;

    let linkIntent: SocialLinkIntent | null = null;
    try {
      const stored = window.sessionStorage.getItem(SOCIAL_LINK_INTENT_STORAGE_KEY);
      if (stored) {
        linkIntent = JSON.parse(stored) as SocialLinkIntent;
      }
    } catch {
      linkIntent = null;
    }

    if (
      linkIntent &&
      linkIntent.targetProvider === provider &&
      linkIntent.sourceUserId &&
      linkIntent.sourceProvider &&
      !isNewUser
    ) {
      const query = new URLSearchParams({
        sourceUserId: linkIntent.sourceUserId,
        sourceProvider: linkIntent.sourceProvider,
        targetUserId: userId,
        targetProvider: provider,
      });
      router.replace(`/auth/link/confirm?${query.toString()}`);
      return;
    }

    if (linkIntent && linkIntent.targetProvider === provider && isNewUser) {
      const query = new URLSearchParams({
        sourceUserId: linkIntent.sourceUserId,
        sourceProvider: linkIntent.sourceProvider,
        targetUserId: userId,
        targetProvider: provider,
        linkError: "target_not_existing",
      });
      router.replace(`/auth/link/confirm?${query.toString()}`);
      return;
    }

    if (isNewUser) {
      startSignup({ userId, provider });
      openSignupStepModal(1);
    } else {
      login({ userId, userRole });
    }

    router.replace("/main");
  }, [
    isNewUser,
    login,
    openSignupStepModal,
    provider,
    router,
    startSignup,
    status,
    userId,
    userRole,
  ]);

  const title =
    status === "success"
      ? "로그인 처리 중입니다..."
      : status === "cancel"
        ? "소셜 로그인이 취소되었습니다."
        : "소셜 로그인에 실패했습니다.";

  const description =
    message ??
    (status === "cancel"
      ? "다시 로그인 버튼을 눌러 재시도할 수 있습니다."
      : "잠시 후 다시 시도해 주세요.");

  return (
    <div className="pointer-events-auto flex h-full w-full items-center justify-center p-6">
      <Card className="w-full max-w-md border-border/80 bg-card/88 text-foreground shadow-[0_24px_80px_rgba(2,8,22,0.45)]">
        <CardContent className="space-y-3 pt-6">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-muted-foreground text-sm">{description}</p>
          {status !== "success" ? (
            <div className="pt-3">
              <Button asChild>
                <Link href="/main">메인으로 돌아가기</Link>
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

export default function SocialCallbackPage() {
  return (
    <Suspense fallback={null}>
      <SocialCallbackContent />
    </Suspense>
  );
}

