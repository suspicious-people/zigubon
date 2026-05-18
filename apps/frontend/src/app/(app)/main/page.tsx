"use client";

import { useEffect } from "react";
import BoniModeToggles from "@/components/common/BoniModeToggles";
import FloatingAuthControls from "@/components/common/FloatingAuthControls";
import { InfoModalHost } from "@/features/main/components/modals/InfoModalHost";
import { MainChatbotPanel } from "@/features/main/components/MainChatbotPanel";
import { OnboardingPreviewExperience } from "@/features/onboarding/components/OnboardingPreviewExperience";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth-store";
import { isSignupModalActive, useUiStore } from "@/store/ui-store";

export default function MainPage() {
  const signupStep = useAuthStore((state) => state.signupStep);
  const activeModal = useUiStore((state) => state.activeModal);
  const onboardingModalOpen = useUiStore((state) => state.onboardingModalOpen);
  const onboardingModalView = useUiStore((state) => state.onboardingModalView);
  const openSignupStepModal = useUiStore((state) => state.openSignupStepModal);
  const openOnboardingModal = useUiStore((state) => state.openOnboardingModal);
  const closeOnboardingModal = useUiStore(
    (state) => state.closeOnboardingModal,
  );
  const isSignupModalOpen = isSignupModalActive(activeModal);
  const isBlockingModalOpen = onboardingModalOpen || isSignupModalOpen;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shouldOpenSignup = params.get("signup") === "1";
    const shouldOpenOnboarding =
      !shouldOpenSignup && params.get("onboarding") === "1";

    if (!shouldOpenSignup && !shouldOpenOnboarding) {
      return;
    }

    if (shouldOpenSignup) {
      openSignupStepModal(signupStep);
    } else {
      openOnboardingModal();
    }

    window.history.replaceState(null, "", "/main");
  }, [openOnboardingModal, openSignupStepModal, signupStep]);

  return (
    <div className="pointer-events-none relative h-full">
      <div
        aria-hidden={isBlockingModalOpen}
        className={cn(
          "pointer-events-none relative h-full transition-opacity duration-200",
          isBlockingModalOpen && "pointer-events-none opacity-0",
        )}
      >
        <BoniModeToggles />
        <FloatingAuthControls />
        <MainChatbotPanel />
        <InfoModalHost />
      </div>
      {onboardingModalOpen ? (
        <OnboardingPreviewExperience
          mode="modal"
          initialView={onboardingModalView}
          onRequestClose={closeOnboardingModal}
        />
      ) : null}
    </div>
  );
}
