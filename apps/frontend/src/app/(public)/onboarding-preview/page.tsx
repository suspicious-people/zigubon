"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  useAuthStore,
  type SocialProvider,
  type SignupProfile,
  type UserRole,
} from "@/store/auth-store";
import { isSignupModalActive, useUiStore } from "@/store/ui-store";
import { toast } from "@/hooks/use-toast";
import { API_BASE_URL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { SignupModal } from "@/features/auth/components/SignupModal";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay/dialog";
import { OnboardingCockpitFrame } from "@/features/onboarding/components/OnboardingCockpitFrame";
import {
  OnboardingSurvey,
  type OnboardingStep,
} from "@/features/onboarding/components/OnboardingSurvey";
import {
  SOCIAL_LINK_CONFIRM_STORAGE_KEY,
  SOCIAL_LINK_INTENT_STORAGE_KEY,
  type SocialLinkConfirmState,
} from "@/features/auth/constants";
import {
  CAREER_STATUS_OPTIONS,
  buildSignupOnboardingPayload,
} from "@/features/onboarding/onboarding-options";
import {
  modalPanelClassName,
  modalPrimaryPillButtonClassName,
  modalSecondaryPillButtonClassName,
  modalSubtleTextClassName,
} from "@/components/ui/overlay/modal-styles";

const initialPreviewProfile: SignupProfile = {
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

type UserSummary = {
  userRole: UserRole;
  providerEmail: string | null;
  providerNickname: string | null;
};

type SelectedOptionResponse = {
  code: string;
  label: string;
};

type OnboardingResponse = {
  userProfile: {
    careerStatus: string;
    explanationLevel: SignupProfile["explanationLevel"];
  };
  jobCategories: {
    roles: SelectedOptionResponse[];
    industries: SelectedOptionResponse[];
  };
  interestTopics: SelectedOptionResponse[];
  assetTopics: SelectedOptionResponse[];
};

const toCodes = (options?: SelectedOptionResponse[]) =>
  options?.map((option) => option.code).filter(Boolean) ?? [];

const SOCIAL_PROVIDER_SET = new Set<SocialProvider>([
  "google",
  "kakao",
  "naver",
]);

const SOCIAL_PROVIDER_LABEL: Record<SocialProvider, string> = {
  google: "구글",
  kakao: "카카오",
  naver: "네이버",
};

function isSocialProvider(value: unknown): value is SocialProvider {
  return (
    typeof value === "string" &&
    SOCIAL_PROVIDER_SET.has(value as SocialProvider)
  );
}

function isSocialLinkConfirmState(
  value: unknown,
): value is SocialLinkConfirmState {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<SocialLinkConfirmState>;
  return (
    typeof candidate.sourceUserId === "string" &&
    candidate.sourceUserId.length > 0 &&
    typeof candidate.targetUserId === "string" &&
    candidate.targetUserId.length > 0 &&
    isSocialProvider(candidate.sourceProvider) &&
    isSocialProvider(candidate.targetProvider) &&
    (candidate.linkError === undefined ||
      candidate.linkError === "target_not_existing")
  );
}

const toSignupProfile = (onboarding: OnboardingResponse): SignupProfile => {
  const careerStatus = onboarding.userProfile.careerStatus ?? "";

  return {
    ...initialPreviewProfile,
    careerStatus,
    explanationLevel: onboarding.userProfile.explanationLevel ?? "GENERAL",
    job:
      CAREER_STATUS_OPTIONS.find((option) => option.code === careerStatus)
        ?.label ?? "",
    roleCategoryCodes: toCodes(onboarding.jobCategories.roles),
    industryCategoryCodes: toCodes(onboarding.jobCategories.industries),
    interestTopicCodes: toCodes(onboarding.interestTopics),
    assetTopicCodes: toCodes(onboarding.assetTopics),
  };
};

type OnboardingPreviewExperienceProps = {
  mode?: "page" | "modal";
  onRequestClose?: () => void;
};

export function OnboardingPreviewExperience({
  mode = "page",
  onRequestClose,
}: OnboardingPreviewExperienceProps = {}) {
  const router = useRouter();
  const authStatus = useAuthStore((state) => state.authStatus);
  const linkedProvider = useAuthStore((state) => state.linkedProvider);
  const login = useAuthStore((state) => state.login);
  const startSignup = useAuthStore((state) => state.startSignup);
  const signupStep = useAuthStore((state) => state.signupStep);
  const activeModal = useUiStore((state) => state.activeModal);
  const openSignupStepModal = useUiStore((state) => state.openSignupStepModal);
  const closeModal = useUiStore((state) => state.closeModal);
  const [step, setStep] = useState<OnboardingStep>(1);
  const [profile, setProfile] = useState<SignupProfile>(initialPreviewProfile);
  const [isCompleting, setIsCompleting] = useState(false);
  const [isLoadingOnboarding, setIsLoadingOnboarding] = useState(false);
  const [linkConfirmState, setLinkConfirmState] =
    useState<SocialLinkConfirmState | null>(null);
  const [linkSummary, setLinkSummary] = useState<UserSummary | null>(null);
  const [isLoadingLinkSummary, setIsLoadingLinkSummary] = useState(false);
  const [isConfirmingLink, setIsConfirmingLink] = useState(false);
  const [linkErrorMessage, setLinkErrorMessage] = useState<string | null>(null);
  const isSignupModalOpen = isSignupModalActive(activeModal);

  const goMain = (navigation: "push" | "replace" = "push") => {
    if (onRequestClose) {
      onRequestClose();
      return;
    }

    if (navigation === "replace") {
      router.replace("/main");
      return;
    }

    router.push("/main");
  };

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(
        SOCIAL_LINK_CONFIRM_STORAGE_KEY,
      );
      if (!raw) return;

      const parsed = JSON.parse(raw) as unknown;
      if (!isSocialLinkConfirmState(parsed)) {
        window.sessionStorage.removeItem(SOCIAL_LINK_CONFIRM_STORAGE_KEY);
        return;
      }

      startSignup({
        userId: parsed.sourceUserId,
        provider: parsed.sourceProvider,
      });
      setLinkConfirmState(parsed);
    } catch {
      window.sessionStorage.removeItem(SOCIAL_LINK_CONFIRM_STORAGE_KEY);
    }
  }, [startSignup]);

  useEffect(() => {
    if (!linkConfirmState || linkConfirmState.linkError) {
      setLinkSummary(null);
      return;
    }

    let ignore = false;

    const loadLinkSummary = async () => {
      setIsLoadingLinkSummary(true);
      setLinkErrorMessage(null);
      try {
        const query = `?provider=${encodeURIComponent(
          linkConfirmState.targetProvider,
        )}`;
        const response = await fetch(
          `${API_BASE_URL}/api/auth/users/${linkConfirmState.targetUserId}/summary${query}`,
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

        if (!ignore) {
          setLinkSummary(payload.data);
        }
      } catch (error) {
        if (!ignore) {
          setLinkErrorMessage(
            error instanceof Error
              ? error.message
              : "계정 정보를 불러오지 못했습니다.",
          );
        }
      } finally {
        if (!ignore) {
          setIsLoadingLinkSummary(false);
        }
      }
    };

    void loadLinkSummary();

    return () => {
      ignore = true;
    };
  }, [linkConfirmState]);

  useEffect(() => {
    if (authStatus !== "member") {
      return;
    }

    let ignore = false;

    const loadOnboarding = async () => {
      setIsLoadingOnboarding(true);
      try {
        const response = await fetch(`${API_BASE_URL}/api/auth/me/onboarding`, {
          method: "GET",
          credentials: "include",
          headers: {
            Accept: "application/json",
          },
        });

        if (response.status === 404) {
          return;
        }

        const payload =
          (await response.json()) as ApiResponse<OnboardingResponse>;
        if (!response.ok || !payload.success || !payload.data) {
          throw new Error(
            payload.error?.message ?? "온보딩 정보를 불러오지 못했습니다.",
          );
        }

        if (!ignore) {
          setProfile(toSignupProfile(payload.data));
        }
      } catch (error) {
        if (!ignore) {
          toast({
            title: "온보딩 불러오기 실패",
            description:
              error instanceof Error
                ? error.message
                : "온보딩 정보를 불러오지 못했습니다.",
          });
        }
      } finally {
        if (!ignore) {
          setIsLoadingOnboarding(false);
        }
      }
    };

    void loadOnboarding();

    return () => {
      ignore = true;
    };
  }, [authStatus]);

  const canComplete =
    profile.interestTopicCodes.length > 0 &&
    profile.careerStatus.trim().length > 0 &&
    profile.roleCategoryCodes.length > 0 &&
    profile.explanationLevel.trim().length > 0;

  const canMoveNext =
    (step === 1 && profile.careerStatus.trim().length > 0) ||
    (step === 2 && profile.roleCategoryCodes.length > 0) ||
    (step === 3 &&
      profile.interestTopicCodes.length > 0 &&
      profile.explanationLevel.trim().length > 0);

  const handleComplete = async () => {
    setIsCompleting(true);
    try {
      const onboarding = buildSignupOnboardingPayload(profile);
      const isSignupPending = authStatus === "social_authed_new";
      const response = await fetch(
        isSignupPending
          ? `${API_BASE_URL}/api/auth/social/signup/complete`
          : `${API_BASE_URL}/api/auth/me/onboarding`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(
            isSignupPending
              ? {
                  linkedProvider,
                  onboarding,
                }
              : onboarding,
          ),
        },
      );

      const payload = (await response.json()) as ApiResponse<
        SocialSignupCompleteResult | unknown
      >;
      if (!response.ok || !payload.success) {
        throw new Error(
          payload.error?.message ?? "온보딩 저장에 실패했습니다.",
        );
      }

      if (isSignupPending) {
        const signupResult = payload.data as SocialSignupCompleteResult | null;
        if (!signupResult) {
          throw new Error("회원가입 완료 응답이 올바르지 않습니다.");
        }
        login({
          userId: signupResult.userId,
          userRole: signupResult.userRole,
        });
      }

      toast({
        title: isSignupPending ? "회원가입 완료" : "온보딩 저장 완료",
        description: "맞춤 이슈 요약에 반영됩니다.",
      });
      goMain();
    } catch (error) {
      toast({
        title: "온보딩 저장 실패",
        description:
          error instanceof Error
            ? error.message
            : "온보딩 저장에 실패했습니다.",
      });
    } finally {
      setIsCompleting(false);
    }
  };

  const handleExit = () => {
    setProfile(initialPreviewProfile);
    setStep(1);
    goMain();
  };

  const clearLinkConfirmSession = () => {
    window.sessionStorage.removeItem(SOCIAL_LINK_CONFIRM_STORAGE_KEY);
    window.sessionStorage.removeItem(SOCIAL_LINK_INTENT_STORAGE_KEY);
  };

  const handleBackToLinkChoices = () => {
    if (!linkConfirmState) return;

    startSignup({
      userId: linkConfirmState.sourceUserId,
      provider: linkConfirmState.sourceProvider,
    });
    clearLinkConfirmSession();
    setLinkConfirmState(null);
    setLinkSummary(null);
    setLinkErrorMessage(null);
    openSignupStepModal(1);
  };

  const handleContinueOriginalSignup = () => {
    clearLinkConfirmSession();
    setLinkConfirmState(null);
    setLinkSummary(null);
    setLinkErrorMessage(null);
  };

  const handleConfirmLink = async () => {
    if (!linkConfirmState) return;

    setIsConfirmingLink(true);
    setLinkErrorMessage(null);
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
            sourceUserId: linkConfirmState.sourceUserId,
            sourceProvider: linkConfirmState.sourceProvider,
            targetUserId: linkConfirmState.targetUserId,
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
      clearLinkConfirmSession();
      setLinkConfirmState(null);
      toast({
        title: "계정 연동 완료",
        description: "기존 계정으로 로그인되었습니다.",
      });
      goMain("replace");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "계정 연동에 실패했습니다.";
      setLinkErrorMessage(message);
      toast({
        title: "계정 연동 실패",
        description: message,
      });
    } finally {
      setIsConfirmingLink(false);
    }
  };

  const providerEmail = linkSummary?.providerEmail?.trim() || null;
  const providerNickname = linkSummary?.providerNickname?.trim() || null;
  const targetProviderLabel = linkConfirmState
    ? SOCIAL_PROVIDER_LABEL[linkConfirmState.targetProvider]
    : "";

  const content = (
    <>
      <OnboardingCockpitFrame>
        <OnboardingSurvey
          profile={profile}
          step={step}
          isCompleting={isCompleting || isLoadingOnboarding}
          linkedProviderLabel="테스트"
          variant="hud"
          canMoveNext={canMoveNext}
          canComplete={canComplete}
          onUpdateProfile={(payload) =>
            setProfile((currentProfile) => ({
              ...currentProfile,
              ...payload,
            }))
          }
          onPrev={() =>
            setStep(
              (currentStep) => Math.max(1, currentStep - 1) as OnboardingStep,
            )
          }
          onNext={() => {
            if (!canMoveNext) return;
            setStep(
              (currentStep) => Math.min(3, currentStep + 1) as OnboardingStep,
            );
          }}
          onComplete={handleComplete}
          onExit={handleExit}
        />
      </OnboardingCockpitFrame>
      <SignupModal
        open={isSignupModalOpen}
        onOpenChange={(open) =>
          open ? openSignupStepModal(signupStep) : closeModal()
        }
      />
      <Dialog
        open={Boolean(linkConfirmState)}
        onOpenChange={(open) => {
          if (!open) handleBackToLinkChoices();
        }}
      >
        <DialogContent
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => event.preventDefault()}
          showCloseButton={false}
          overlayClassName="bg-black/18 backdrop-blur-[1px]"
          className="w-[min(92vw,42rem)] max-w-none p-7 sm:max-w-none"
        >
          {linkConfirmState?.linkError === "target_not_existing" ? (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle className="text-2xl text-card-foreground">
                  계정 연동 불가
                </DialogTitle>
                <DialogDescription className={modalSubtleTextClassName}>
                  선택한 계정이 기존 회원이 아니라서 연동할 수 없습니다.
                </DialogDescription>
              </DialogHeader>

              <p className="rounded-lg border border-rose-300/30 bg-rose-300/10 px-3 py-2 text-sm text-rose-100">
                다른 소셜 계정으로 다시 시도해 주세요.
              </p>
              {linkErrorMessage ? (
                <p className="rounded-lg border border-rose-300/30 bg-rose-300/10 px-3 py-2 text-sm text-rose-100">
                  {linkErrorMessage}
                </p>
              ) : null}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleBackToLinkChoices}
                  className={cn(
                    modalSecondaryPillButtonClassName,
                    "px-5 py-2 text-sm font-semibold",
                  )}
                >
                  다른 계정 선택
                </button>
                <button
                  type="button"
                  onClick={handleContinueOriginalSignup}
                  className={cn(
                    modalPrimaryPillButtonClassName,
                    "px-5 py-2 text-sm font-bold",
                  )}
                >
                  온보딩 계속
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle className="text-2xl text-card-foreground">
                  기존 계정 연동 확인
                </DialogTitle>
                <DialogDescription className={modalSubtleTextClassName}>
                  기존 계정 정보를 확인한 뒤 맞으면 연동을 완료합니다.
                </DialogDescription>
              </DialogHeader>

              <div
                className={cn(modalPanelClassName, "rounded-2xl p-4 text-sm")}
              >
                {isLoadingLinkSummary ? (
                  <p className="text-white/58">
                    기존 계정 정보를 불러오는 중...
                  </p>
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
                      <p className="text-white/58">
                        표시할 계정 정보가 없습니다.
                      </p>
                    ) : null}
                  </>
                )}
              </div>

              <p className="text-sm text-white/82">
                이 계정이 맞나요? 맞다면{" "}
                <span className="font-semibold text-primary">
                  {targetProviderLabel}
                </span>{" "}
                계정을 현재 계정에 연결합니다.
              </p>

              {linkErrorMessage ? (
                <p className="rounded-lg border border-rose-300/30 bg-rose-300/10 px-3 py-2 text-sm text-rose-100">
                  {linkErrorMessage}
                </p>
              ) : null}

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleBackToLinkChoices}
                  className={cn(
                    modalSecondaryPillButtonClassName,
                    "px-5 py-2 text-sm font-semibold",
                  )}
                >
                  아니요, 돌아갈게요
                </button>
                <button
                  type="button"
                  onClick={handleConfirmLink}
                  disabled={isLoadingLinkSummary || isConfirmingLink}
                  className={cn(
                    modalPrimaryPillButtonClassName,
                    "px-5 py-2 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-55",
                  )}
                >
                  {isConfirmingLink ? "연동 중..." : "네, 이 계정이 맞아요"}
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );

  if (mode === "modal") {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="온보딩"
        className="pointer-events-auto fixed inset-0 z-[80] min-h-screen overflow-hidden bg-background/80 text-card-foreground backdrop-blur-[2px]"
      >
        {content}
      </div>
    );
  }

  return (
    <main className="pointer-events-auto min-h-screen text-white">
      {content}
    </main>
  );
}

export default function OnboardingPreviewPage() {
  return <OnboardingPreviewExperience />;
}
