"use client";

import { useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CircleAlert, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/action/button";
import { modalSurfaceMutedClassName } from "@/components/ui/overlay/modal-styles";
import GlobeVisualization from "@/features/main/components/globe/GlobeVisualization";
import { OnboardingCockpitFrame } from "@/features/onboarding/components/OnboardingCockpitFrame";
import { cn } from "@/lib/utils";
import {
  useAuthStore,
  type SocialProvider,
  type UserRole,
} from "@/store/auth-store";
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
const GLOBE_WAITING_TIPS = [
  "국가를 선택하면 해당 지역의 최신 이슈 흐름을 바로 살펴볼 수 있어요.",
  "맞춤 이슈를 설정하면 내 관심 분야에 가까운 소식을 더 먼저 볼 수 있어요.",
  "지구본은 드래그로 돌리고, 스크롤로 가까이 보거나 멀리 볼 수 있어요.",
  "보니에게 국가명과 궁금한 주제를 함께 말하면 더 정확한 답을 받을 수 있어요.",
];

function isSocialProvider(value: string | null): value is SocialProvider {
  return value !== null && SOCIAL_PROVIDER_SET.has(value as SocialProvider);
}

function isUserRole(value: string | null): value is UserRole {
  return value !== null && USER_ROLE_SET.has(value as UserRole);
}

function getWaitingTip(provider: string | null) {
  const seed = provider ?? "ziguBon";
  const total = Array.from(seed).reduce(
    (sum, char) => sum + char.charCodeAt(0),
    0,
  );

  return GLOBE_WAITING_TIPS[total % GLOBE_WAITING_TIPS.length];
}

function SocialCallbackWaitingView({ provider }: { provider?: string | null }) {
  const tip = getWaitingTip(provider ?? null);

  return (
    <div className="login-starfield-overlay pointer-events-auto fixed inset-0 z-[100] flex min-h-screen w-screen items-center justify-center overflow-hidden px-6 text-white">
      <div className="relative z-10 flex max-w-2xl items-center justify-center gap-3 text-center text-base font-medium leading-7 text-white/58 md:text-lg">
        <Lightbulb className="size-4 shrink-0 text-cyan-100/60" />
        <p className="break-keep">{tip}</p>
      </div>
    </div>
  );
}

function SocialCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const login = useAuthStore((state) => state.login);
  const startSignup = useAuthStore((state) => state.startSignup);

  const status = searchParams.get("status");
  const provider = searchParams.get("provider");
  const message = searchParams.get("message");
  const userId = searchParams.get("userId");
  const userRole = searchParams.get("userRole");
  const providerNickname = searchParams.get("providerNickname");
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
        displayName: providerNickname,
      });
      router.replace("/main?onboarding=1");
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
        displayName: providerNickname,
      });
      router.replace("/main?onboarding=1");
      return;
    }

    if (isNewUser) {
      startSignup({ userId, provider, displayName: providerNickname });
    } else {
      login({ userId, userRole, displayName: providerNickname });
    }

    router.replace(isNewUser ? "/main?onboarding=1&signup=1" : "/main");
  }, [
    isNewUser,
    login,
    provider,
    providerNickname,
    router,
    startSignup,
    status,
    userId,
    userRole,
  ]);

  if (status === "success") {
    return <SocialCallbackWaitingView provider={provider} />;
  }

  const title =
    status === "cancel"
      ? "소셜 로그인이 취소되었습니다."
      : "소셜 로그인에 실패했습니다.";

  const description =
    message ??
    (status === "cancel"
      ? "다시 로그인 버튼을 눌러 재시도할 수 있습니다."
      : "잠시 후 다시 시도해 주세요.");

  const providerLabel = isSocialProvider(provider)
    ? SOCIAL_PROVIDER_LABEL[provider]
    : "Social";

  return (
    <div className="pointer-events-auto fixed inset-0 z-[100] flex min-h-screen w-screen items-center justify-center overflow-hidden bg-background px-6 text-card-foreground">
      <div className="absolute inset-0 z-0">
        <GlobeVisualization isLanding />
      </div>

      <div className="relative z-10 h-screen w-full">
        <OnboardingCockpitFrame>
          <div
            className={cn(
              "flex w-full max-w-3xl flex-col items-center p-8 text-center sm:p-10",
              modalSurfaceMutedClassName,
            )}
          >
            <div className="mb-8 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/16 bg-white/8 text-primary shadow-[0_18px_45px_rgba(2,6,23,0.2)]">
              <CircleAlert className="h-7 w-7" />
            </div>

            <p className="mb-4 text-sm font-semibold text-muted-foreground uppercase">
              {providerLabel} Authentication
            </p>
            <h1 className="max-w-3xl text-4xl leading-tight font-semibold text-card-foreground md:text-5xl">
              {title}
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground/90 md:text-lg">
              {description}
            </p>

            <div className="mt-10">
              <Button asChild size="lg">
                <Link href="/main">메인으로 돌아가기</Link>
              </Button>
            </div>
          </div>
        </OnboardingCockpitFrame>
      </div>
    </div>
  );
}

export default function SocialCallbackPage() {
  return (
    <Suspense fallback={<SocialCallbackWaitingView />}>
      <SocialCallbackContent />
    </Suspense>
  );
}
