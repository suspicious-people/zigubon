"use client";

import { useEffect, useMemo, useState, Suspense, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/action/button";
import GlobeVisualization from "@/features/main/components/globe/GlobeVisualization";
import { OnboardingCockpitFrame } from "@/features/onboarding/components/OnboardingCockpitFrame";
import {
  useAuthStore,
  type SocialProvider,
  type UserRole,
} from "@/store/auth-store";
import { useUiStore } from "@/store/ui-store";
import { toast } from "@/hooks/use-toast";
import { API_BASE_URL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import {
  SOCIAL_LINK_INTENT_STORAGE_KEY,
  type SocialLinkIntent,
} from "@/features/auth/constants";
import {
  modalPanelClassName,
  modalPrimaryPillButtonClassName,
  modalSurfaceMutedClassName,
  modalSubtleTextClassName,
} from "@/components/ui/overlay/modal-styles";

type UserSummary = {
  userRole: UserRole;
  providerEmail: string | null;
  providerNickname: string | null;
};

type ApiResponse<T> = {
  success: boolean;
  data: T | null;
  error?: {
    code: string;
    message: string;
  } | null;
};

const SOCIAL_PROVIDER_SET = new Set<SocialProvider>([
  "google",
  "kakao",
  "naver",
]);

function isSocialProvider(value: string | null): value is SocialProvider {
  return value !== null && SOCIAL_PROVIDER_SET.has(value as SocialProvider);
}

function LinkConfirmModalShell({
  children,
  maxWidthClassName = "max-w-xl",
}: {
  children: ReactNode;
  maxWidthClassName?: string;
}) {
  return (
    <div className="pointer-events-auto fixed inset-0 z-[90] min-h-screen w-screen overflow-hidden bg-background text-card-foreground">
      <div className="absolute inset-0 z-0">
        <GlobeVisualization isLanding />
      </div>
      <div className="relative z-10 h-screen w-full">
        <OnboardingCockpitFrame>
          <section
            className={cn(
              "w-full p-6 sm:p-8",
              maxWidthClassName,
              modalSurfaceMutedClassName,
            )}
          >
            {children}
          </section>
        </OnboardingCockpitFrame>
      </div>
    </div>
  );
}

function SocialLinkConfirmContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const login = useAuthStore((state) => state.login);
  const startSignup = useAuthStore((state) => state.startSignup);
  const openSignupStepModal = useUiStore((state) => state.openSignupStepModal);

  const sourceUserId = searchParams.get("sourceUserId");
  const sourceProvider = searchParams.get("sourceProvider");
  const targetUserId = searchParams.get("targetUserId");
  const targetProvider = searchParams.get("targetProvider");
  const linkError = searchParams.get("linkError");
  const isTargetNotExisting = linkError === "target_not_existing";

  const [summary, setSummary] = useState<UserSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [linkIntent, setLinkIntent] = useState<SocialLinkIntent | null>(null);

  const isValidParams = useMemo(
    () =>
      Boolean(sourceUserId) &&
      Boolean(targetUserId) &&
      isSocialProvider(sourceProvider) &&
      isSocialProvider(targetProvider),
    [sourceProvider, sourceUserId, targetProvider, targetUserId],
  );

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(SOCIAL_LINK_INTENT_STORAGE_KEY);
      if (!raw) {
        setLinkIntent(null);
        return;
      }
      const parsed = JSON.parse(raw) as SocialLinkIntent;
      setLinkIntent(parsed);
    } catch {
      setLinkIntent(null);
    }
  }, []);

  useEffect(() => {
    if (!isValidParams || !targetUserId) return;
    if (isTargetNotExisting) {
      setErrorMessage(null);
      setSummary(null);
      return;
    }

    const fetchSummary = async () => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const query = targetProvider
          ? `?provider=${encodeURIComponent(targetProvider)}`
          : "";
        const response = await fetch(
          `${API_BASE_URL}/api/auth/users/${targetUserId}/summary${query}`,
          {
            method: "GET",
            cache: "no-store",
            credentials: "include",
          },
        );

        const payload = (await response.json()) as ApiResponse<UserSummary>;
        if (!response.ok || !payload.success || !payload.data) {
          throw new Error(
            payload.error?.message ?? "계정 정보를 불러오지 못했습니다.",
          );
        }

        setSummary(payload.data);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "계정 정보를 불러오지 못했습니다.";
        setErrorMessage(message);
      } finally {
        setLoading(false);
      }
    };

    fetchSummary();
  }, [isTargetNotExisting, isValidParams, targetProvider, targetUserId]);

  const providerEmail = summary?.providerEmail?.trim() || null;
  const providerNickname = summary?.providerNickname?.trim() || null;

  const resumeSignupWithSourceAccount = (openLinkChoices: boolean) => {
    if (!linkIntent?.sourceUserId || !linkIntent.sourceProvider) {
      setErrorMessage(
        "초기 소셜 로그인 정보가 없어 가입을 완료할 수 없습니다.",
      );
      return;
    }

    startSignup({
      userId: linkIntent.sourceUserId,
      provider: linkIntent.sourceProvider,
    });
    window.sessionStorage.removeItem(SOCIAL_LINK_INTENT_STORAGE_KEY);
    if (openLinkChoices) {
      openSignupStepModal(1);
    }
    toast({
      title: openLinkChoices ? "계정 선택으로 돌아가기" : "온보딩 재개",
      description: openLinkChoices
        ? "다른 기존 계정을 선택하거나 연결 없이 진행할 수 있습니다."
        : "처음 소셜 계정으로 회원가입을 계속 진행합니다.",
    });
    router.replace("/main?onboarding=1");
  };

  const handleResumeOnboardingWithSourceAccount = () => {
    resumeSignupWithSourceAccount(false);
  };

  const handleConfirmLink = async () => {
    if (
      !isValidParams ||
      !sourceUserId ||
      !targetUserId ||
      !sourceProvider ||
      !linkIntent
    ) {
      setErrorMessage("연동 세션이 만료되었습니다. 다시 시도해 주세요.");
      return;
    }

    if (
      linkIntent.sourceUserId !== sourceUserId ||
      linkIntent.sourceProvider !== sourceProvider ||
      linkIntent.targetProvider !== targetProvider
    ) {
      setErrorMessage("연동 정보가 일치하지 않습니다. 다시 시도해 주세요.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/auth/social/link/confirm`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            sourceUserId,
            sourceProvider,
            targetUserId,
          }),
        },
      );

      const payload = (await response.json()) as ApiResponse<{
        userId: string;
        userRole: UserRole;
      }>;

      if (!response.ok || !payload.success || !payload.data) {
        throw new Error(payload.error?.message ?? "계정 연동에 실패했습니다.");
      }

      login({
        userId: payload.data.userId,
        userRole: payload.data.userRole,
      });
      window.sessionStorage.removeItem(SOCIAL_LINK_INTENT_STORAGE_KEY);
      toast({
        title: "계정 연동 완료",
        description: "기존 계정으로 로그인되었습니다.",
      });
      router.replace("/main");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "계정 연동에 실패했습니다.";
      setErrorMessage(message);
      toast({
        title: "계정 연동 실패",
        description: message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelLink = () => {
    resumeSignupWithSourceAccount(true);
  };

  if (!isValidParams) {
    return (
      <LinkConfirmModalShell maxWidthClassName="max-w-md">
        <div className="space-y-3">
          <h1 className="text-2xl font-semibold">
            연동 정보를 확인할 수 없습니다.
          </h1>
          <p className={cn("text-sm", modalSubtleTextClassName)}>
            다시 소셜 로그인을 진행해 주세요.
          </p>
          <div className="pt-3">
            <Button asChild>
              <Link href="/main">메인으로 돌아가기</Link>
            </Button>
          </div>
        </div>
      </LinkConfirmModalShell>
    );
  }

  if (isTargetNotExisting) {
    return (
      <LinkConfirmModalShell>
        <div className="space-y-3">
          <h1 className="text-2xl font-semibold">계정 연동 불가</h1>
          <p className="mt-3 rounded-lg border border-rose-300/30 bg-rose-300/10 px-3 py-2 text-sm text-rose-100">
            선택한 계정이 기존 회원이 아니라서 연동할 수 없습니다.
          </p>
          <p className={cn("text-sm", modalSubtleTextClassName)}>
            다른 소셜 계정으로 다시 시도해 주세요.
          </p>
          {errorMessage ? (
            <p className="mt-3 rounded-lg border border-rose-300/30 bg-rose-300/10 px-3 py-2 text-sm text-rose-100">
              {errorMessage}
            </p>
          ) : null}
          <div className="mt-6 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={handleCancelLink}
              className="text-white/78 hover:text-white"
            >
              취소
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleResumeOnboardingWithSourceAccount}
              disabled={submitting}
              className={modalPrimaryPillButtonClassName}
            >
              {submitting ? "이동 중..." : "처음 계정으로 온보딩 계속"}
            </Button>
          </div>
        </div>
      </LinkConfirmModalShell>
    );
  }

  return (
    <LinkConfirmModalShell maxWidthClassName="max-w-2xl">
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-semibold">기존 계정 연동 확인</h1>
          <p className={cn("mt-2 text-sm", modalSubtleTextClassName)}>
            기존 계정 정보를 확인한 뒤 맞으면 연동을 완료합니다.
          </p>
        </div>

        <div className={cn(modalPanelClassName, "rounded-2xl p-4 text-sm")}>
          {loading ? (
            <p className="text-white/58">기존 계정 정보를 불러오는 중...</p>
          ) : (
            <>
              {providerEmail ? (
                <p>
                  <span className="text-white/54">이메일: </span>
                  <span className="font-medium text-white">
                    {providerEmail}
                  </span>
                </p>
              ) : null}
              {providerNickname ? (
                <p className="mt-2">
                  <span className="text-white/54">닉네임: </span>
                  <span className="font-medium text-white">
                    {providerNickname}
                  </span>
                </p>
              ) : null}
              {!providerEmail && !providerNickname ? (
                <p className="mt-2 text-white/58">
                  표시할 계정 정보가 없습니다.
                </p>
              ) : null}
            </>
          )}
        </div>

        <p className="text-sm text-white/82">
          이 계정이 맞나요? 맞다면{" "}
          <span className="font-semibold text-primary">{sourceProvider}</span>{" "}
          계정을 현재 계정에 연결합니다.
        </p>

        {errorMessage ? (
          <p className="rounded-lg border border-rose-300/30 bg-rose-300/10 px-3 py-2 text-sm text-rose-100">
            {errorMessage}
          </p>
        ) : null}

        <div className="mt-2 flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="ghost"
            onClick={handleCancelLink}
            className="text-white/78 hover:text-white"
          >
            아니요, 돌아갈게요
          </Button>
          <Button
            type="button"
            onClick={handleConfirmLink}
            disabled={loading || submitting}
            className={cn(modalPrimaryPillButtonClassName, "min-w-[160px]")}
          >
            {submitting ? "연동 중..." : "네, 이 계정이 맞아요"}
          </Button>
        </div>
      </div>
    </LinkConfirmModalShell>
  );
}

export default function SocialLinkConfirmPage() {
  return (
    <Suspense fallback={null}>
      <SocialLinkConfirmContent />
    </Suspense>
  );
}
