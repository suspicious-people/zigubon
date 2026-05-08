"use client";

import { useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CircleAlert, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/action/button";
import GlobeVisualization from "@/features/main/components/globe/GlobeVisualization";
import { OnboardingCockpitFrame } from "@/features/onboarding/components/OnboardingCockpitFrame";
import {
  useAuthStore,
  type SocialProvider,
  type UserRole,
} from "@/store/auth-store";
import { useUiStore } from "@/store/ui-store";
import {
  SOCIAL_LINK_CONFIRM_STORAGE_KEY,
  SOCIAL_LINK_INTENT_STORAGE_KEY,
  type SocialLinkIntent,
  type SocialLinkConfirmState,
} from "@/features/auth/constants";

const SOCIAL_PROVIDER_SET = new Set<SocialProvider>([
  "google",
  "kakao",
  "naver",
]);
const USER_ROLE_SET = new Set<UserRole>(["USER", "ADMIN"]);
const SOCIAL_PROVIDER_LABEL: Record<SocialProvider, string> = {
  google: "Google",
  kakao: "Kakao",
  naver: "Naver",
};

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
      const stored = window.sessionStorage.getItem(
        SOCIAL_LINK_INTENT_STORAGE_KEY,
      );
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
      const confirmState: SocialLinkConfirmState = {
        sourceUserId: linkIntent.sourceUserId,
        sourceProvider: linkIntent.sourceProvider,
        targetUserId: userId,
        targetProvider: provider,
      };
      window.sessionStorage.setItem(
        SOCIAL_LINK_CONFIRM_STORAGE_KEY,
        JSON.stringify(confirmState),
      );
      startSignup({
        userId: linkIntent.sourceUserId,
        provider: linkIntent.sourceProvider,
      });
      router.replace("/onboarding-preview");
      return;
    }

    if (linkIntent && linkIntent.targetProvider === provider && isNewUser) {
      const confirmState: SocialLinkConfirmState = {
        sourceUserId: linkIntent.sourceUserId,
        sourceProvider: linkIntent.sourceProvider,
        targetUserId: userId,
        targetProvider: provider,
        linkError: "target_not_existing",
      };
      window.sessionStorage.setItem(
        SOCIAL_LINK_CONFIRM_STORAGE_KEY,
        JSON.stringify(confirmState),
      );
      startSignup({
        userId: linkIntent.sourceUserId,
        provider: linkIntent.sourceProvider,
      });
      router.replace("/onboarding-preview");
      return;
    }

    if (isNewUser) {
      startSignup({ userId, provider });
      openSignupStepModal(1);
    } else {
      login({ userId, userRole });
    }

    router.replace(isNewUser ? "/onboarding-preview" : "/main");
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
    (status === "success"
      ? isNewUser
        ? "온보딩 화면으로 이동하고 있습니다."
        : "서비스 화면으로 이동하고 있습니다."
      : status === "cancel"
        ? "다시 로그인 버튼을 눌러 재시도할 수 있습니다."
        : "잠시 후 다시 시도해 주세요.");

  const providerLabel = isSocialProvider(provider)
    ? SOCIAL_PROVIDER_LABEL[provider]
    : "Social";
  const isProcessing = status === "success";

  return (
    <div className="pointer-events-auto fixed inset-0 z-[100] flex min-h-screen w-screen items-center justify-center overflow-hidden bg-[#0a0f18] px-6 text-white">
      <div className="absolute inset-0 z-0">
        <GlobeVisualization isLanding />
      </div>

      <div className="relative z-10 h-screen w-full">
        <OnboardingCockpitFrame>
          <div className="flex w-full max-w-3xl flex-col items-center rounded-[28px] border border-cyan-100/20 bg-[#07111f]/88 p-8 text-center shadow-[0_30px_100px_rgba(2,8,23,0.72)] backdrop-blur-xl sm:p-10">
            <div className="mb-8 flex h-16 w-16 items-center justify-center rounded-2xl border border-cyan-100/25 bg-cyan-100/10 text-cyan-100 shadow-[0_20px_80px_rgba(34,211,238,0.16)]">
              {isProcessing ? (
                <LoaderCircle className="h-7 w-7 animate-spin" />
              ) : (
                <CircleAlert className="h-7 w-7" />
              )}
            </div>

            <p className="mb-4 text-sm font-semibold text-cyan-100/70 uppercase">
              {providerLabel} Authentication
            </p>
            <h1 className="max-w-3xl text-4xl leading-tight font-semibold text-white md:text-5xl">
              {title}
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-white/60 md:text-lg">
              {description}
            </p>

            {isProcessing ? (
              <div className="mt-10 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-white/10">
                <div className="h-full w-1/2 animate-[pulse_1.2s_ease-in-out_infinite] rounded-full bg-cyan-200/80" />
              </div>
            ) : (
              <div className="mt-10">
                <Button asChild size="lg">
                  <Link href="/main">메인으로 돌아가기</Link>
                </Button>
              </div>
            )}
          </div>
        </OnboardingCockpitFrame>
      </div>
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

