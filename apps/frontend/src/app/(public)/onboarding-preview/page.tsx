"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { SignupProfile, SignupStep } from "@/store/auth-store";
import { OnboardingCockpitFrame } from "@/features/onboarding/components/OnboardingCockpitFrame";
import { OnboardingSurvey } from "@/features/onboarding/components/OnboardingSurvey";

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

export default function OnboardingPreviewPage() {
  const router = useRouter();
  const [step, setStep] = useState<SignupStep>(1);
  const [profile, setProfile] = useState<SignupProfile>(initialPreviewProfile);
  const [isCompleting, setIsCompleting] = useState(false);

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

  const handleComplete = () => {
    setIsCompleting(true);
    window.setTimeout(() => {
      setIsCompleting(false);
      window.alert("온보딩 UI 미리보기 완료");
    }, 450);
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
          isCompleting={isCompleting}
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
