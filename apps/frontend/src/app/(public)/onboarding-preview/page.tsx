"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  useAuthStore,
  type SignupProfile,
  type SignupStep,
} from "@/store/auth-store";
import { toast } from "@/hooks/use-toast";
import { API_BASE_URL } from "@/lib/constants";
import { OnboardingCockpitFrame } from "@/features/onboarding/components/OnboardingCockpitFrame";
import { OnboardingSurvey } from "@/features/onboarding/components/OnboardingSurvey";
import {
  CAREER_STATUS_OPTIONS,
  buildSignupOnboardingPayload,
} from "@/features/onboarding/onboarding-options";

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

export default function OnboardingPreviewPage() {
  const router = useRouter();
  const authStatus = useAuthStore((state) => state.authStatus);
  const linkedProvider = useAuthStore((state) => state.linkedProvider);
  const login = useAuthStore((state) => state.login);
  const [step, setStep] = useState<SignupStep>(1);
  const [profile, setProfile] = useState<SignupProfile>(initialPreviewProfile);
  const [isCompleting, setIsCompleting] = useState(false);
  const [isLoadingOnboarding, setIsLoadingOnboarding] = useState(false);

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

        const payload = (await response.json()) as ApiResponse<OnboardingResponse>;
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

  const canMoveNext =
    (step === 1 && profile.interestTopicCodes.length > 0) ||
    (step === 2 &&
      profile.careerStatus.trim().length > 0 &&
      profile.roleCategoryCodes.length > 0);

  const canComplete =
    step === 3 &&
    profile.interestTopicCodes.length > 0 &&
    profile.careerStatus.trim().length > 0 &&
    profile.roleCategoryCodes.length > 0;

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
      router.push("/main");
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
    router.back();
  };

  return (
    <main className="pointer-events-auto min-h-screen text-white">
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
            setStep((currentStep) => Math.max(1, currentStep - 1) as SignupStep)
          }
          onNext={() => {
            if (!canMoveNext) return;
            setStep(
              (currentStep) => Math.min(3, currentStep + 1) as SignupStep,
            );
          }}
          onComplete={handleComplete}
          onExit={handleExit}
        />
      </OnboardingCockpitFrame>
    </main>
  );
}
