"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay/dialog";
import { useRouter } from "next/navigation";
import { useAuthStore, type SocialProvider } from "@/store/auth-store";
import { useUiStore } from "@/store/ui-store";
import { toast } from "@/hooks/use-toast";
import { API_BASE_URL } from "@/lib/constants";
import {
  SOCIAL_LINK_INTENT_STORAGE_KEY,
  type SocialLinkIntent,
} from "@/features/auth/constants";
import { OnboardingCockpitFrame } from "@/features/onboarding/components/OnboardingCockpitFrame";
import { OnboardingSurvey } from "@/features/onboarding/components/OnboardingSurvey";
import { buildSignupOnboardingPayload } from "@/features/onboarding/onboarding-options";

const SOCIAL_PROVIDER_LABEL: Record<SocialProvider, string> = {
  google: "구글",
  kakao: "카카오",
  naver: "네이버",
};

const getLinkCandidates = (
  provider: SocialProvider | null,
): SocialProvider[] => {
  if (!provider) return [];
  return (["google", "kakao", "naver"] as SocialProvider[]).filter(
    (candidate) => candidate !== provider,
  );
};

type SignupModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type ApiResponse<T> = {
  success: boolean;
  data: T | null;
  error?: {
    code: string;
    message: string;
  } | null;
};

type SocialSignupCompleteResult = {
  userId: string;
  userRole: "USER" | "ADMIN";
};

export function SignupModal({ open, onOpenChange }: SignupModalProps) {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const signupStep = useAuthStore((state) => state.signupStep);
  const signupProfile = useAuthStore((state) => state.signupProfile);
  const pendingSignupUserId = useAuthStore(
    (state) => state.pendingSignupUserId,
  );
  const pendingSignupProvider = useAuthStore(
    (state) => state.pendingSignupProvider,
  );
  const linkedProvider = useAuthStore((state) => state.linkedProvider);
  const hasSignupLinkDecision = useAuthStore(
    (state) => state.hasSignupLinkDecision,
  );
  const updateSignupProfile = useAuthStore(
    (state) => state.updateSignupProfile,
  );
  const chooseSignupLink = useAuthStore((state) => state.chooseSignupLink);
  const nextSignupStep = useAuthStore((state) => state.nextSignupStep);
  const prevSignupStep = useAuthStore((state) => state.prevSignupStep);
  const resetSignup = useAuthStore((state) => state.resetSignup);
  const openSignupStepModal = useUiStore((state) => state.openSignupStepModal);
  const closeModal = useUiStore((state) => state.closeModal);
  const [isCompleting, setIsCompleting] = useState(false);

  useEffect(() => {
    if (!open) return;
    openSignupStepModal(signupStep);
  }, [open, openSignupStepModal, signupStep]);

  const linkCandidates = getLinkCandidates(pendingSignupProvider);
  const shouldShowLinkSelection =
    signupStep === 1 && linkCandidates.length > 0 && !hasSignupLinkDecision;

  const canMoveNext =
    (signupStep === 1 && signupProfile.interestTopicCodes.length > 0) ||
    (signupStep === 2 &&
      signupProfile.careerStatus.trim().length > 0 &&
      signupProfile.roleCategoryCodes.length > 0);

  const canComplete =
    signupStep === 3 &&
    signupProfile.interestTopicCodes.length > 0 &&
    signupProfile.careerStatus.trim().length > 0 &&
    signupProfile.roleCategoryCodes.length > 0;

  const handleComplete = async () => {
    setIsCompleting(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/auth/social/signup/complete`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            linkedProvider,
            onboarding: buildSignupOnboardingPayload(signupProfile),
          }),
        },
      );

      const payload =
        (await response.json()) as ApiResponse<SocialSignupCompleteResult>;
      if (!response.ok || !payload.success || !payload.data) {
        throw new Error(
          payload.error?.message ?? "회원가입 완료 처리에 실패했습니다.",
        );
      }

      login({
        userId: payload.data.userId,
        userRole: payload.data.userRole,
      });
      toast({
        title: "회원가입 완료",
        description: "환영합니다. 메인 화면으로 이동합니다.",
      });
      closeModal();
      router.push("/main");
    } catch (error) {
      toast({
        title: "회원가입 실패",
        description:
          error instanceof Error
            ? error.message
            : "회원가입 완료 처리에 실패했습니다.",
      });
    } finally {
      setIsCompleting(false);
    }
  };

  const handleLinkedAccountLogin = (provider: SocialProvider) => {
    if (!pendingSignupUserId || !pendingSignupProvider) {
      toast({
        title: "연동 준비 정보가 없습니다.",
        description: "다시 로그인 후 시도해주세요.",
      });
      return;
    }

    const linkIntent: SocialLinkIntent = {
      sourceUserId: pendingSignupUserId,
      sourceProvider: pendingSignupProvider,
      targetProvider: provider,
    };
    window.sessionStorage.setItem(
      SOCIAL_LINK_INTENT_STORAGE_KEY,
      JSON.stringify(linkIntent),
    );
    window.location.href = `${API_BASE_URL}/api/auth/social/${provider}/start`;
  };

  const handleNext = () => {
    if (!canMoveNext) return;
    nextSignupStep();
    openSignupStepModal(Math.min(3, signupStep + 1) as 1 | 2 | 3);
  };

  const handlePrev = () => {
    if (signupStep === 1) return;
    prevSignupStep();
    openSignupStepModal(Math.max(1, signupStep - 1) as 1 | 2 | 3);
  };

  const handleExitOnboarding = () => {
    resetSignup();
    closeModal();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => event.preventDefault()}
        showCloseButton={false}
        overlayClassName="bg-black/12 backdrop-blur-[1px]"
        className="h-screen max-h-screen w-screen max-w-none rounded-none border-0 bg-transparent p-0 text-white shadow-none"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>회원가입 온보딩</DialogTitle>
          <DialogDescription>
            관심사, 활동 정보, 보유 자산을 입력합니다.
          </DialogDescription>
        </DialogHeader>

        {shouldShowLinkSelection ? (
          <div className="rounded-[28px] border border-cyan-100/28 bg-[#020711]/96 p-7 text-white shadow-[0_30px_100px_rgba(2,12,27,0.85)]">
            <div className="space-y-2">
              <p className="text-2xl font-semibold text-cyan-50">
                기존에 가입한 계정이 있나요?
              </p>
              <p className="text-sm font-medium text-white/62">
                지금 선택한{" "}
                {pendingSignupProvider
                  ? SOCIAL_PROVIDER_LABEL[pendingSignupProvider]
                  : "소셜"}{" "}
                계정을 기존 계정과 연결할 수 있습니다.
              </p>
            </div>
            <div className="mt-6 space-y-3">
              {linkCandidates.map((provider) => (
                <button
                  key={provider}
                  type="button"
                  onClick={() => handleLinkedAccountLogin(provider)}
                  className="flex w-full items-center justify-between rounded-2xl border border-cyan-100/22 bg-white/[0.06] px-5 py-4 text-left text-sm font-bold text-cyan-50 transition hover:border-cyan-100/50 hover:bg-cyan-100/12"
                >
                  <span>{SOCIAL_PROVIDER_LABEL[provider]} 계정과 연결하기</span>
                  <span className="text-xs text-cyan-100/65">선택</span>
                </button>
              ))}
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => chooseSignupLink(null)}
                className="rounded-full border border-white/18 bg-white/[0.05] px-5 py-2 text-sm font-semibold text-white/80 transition hover:bg-white/12 hover:text-white"
              >
                연결 없이 회원가입
              </button>
            </div>
          </div>
        ) : (
          <OnboardingCockpitFrame>
            <OnboardingSurvey
              profile={signupProfile}
              step={signupStep}
              isCompleting={isCompleting}
              linkedProviderLabel={
                linkedProvider ? SOCIAL_PROVIDER_LABEL[linkedProvider] : null
              }
              variant="hud"
              canMoveNext={canMoveNext}
              canComplete={canComplete}
              onUpdateProfile={updateSignupProfile}
              onPrev={handlePrev}
              onNext={handleNext}
              onComplete={handleComplete}
              onExit={handleExitOnboarding}
            />
          </OnboardingCockpitFrame>
        )}
      </DialogContent>
    </Dialog>
  );
}
