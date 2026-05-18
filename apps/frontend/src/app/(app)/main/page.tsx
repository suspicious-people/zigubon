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
  const authStatus = useAuthStore((state) => state.authStatus);
  const signupStep = useAuthStore((state) => state.signupStep);
  const activeModal = useUiStore((state) => state.activeModal);
  const onboardingModalOpen = useUiStore((state) => state.onboardingModalOpen);
  const onboardingModalView = useUiStore((state) => state.onboardingModalView);
  const openLoginModal = useUiStore((state) => state.openLoginModal);
  const openSignupStepModal = useUiStore((state) => state.openSignupStepModal);
  const openOnboardingModal = useUiStore((state) => state.openOnboardingModal);
  const closeOnboardingModal = useUiStore(
    (state) => state.closeOnboardingModal,
  );
  const isSignupModalOpen = isSignupModalActive(activeModal);
  const shouldRenderOnboardingModal =
    onboardingModalOpen &&
    (onboardingModalView !== "profiles" || authStatus === "member");
  const isBlockingModalOpen = shouldRenderOnboardingModal || isSignupModalOpen;

  useEffect(() => {
    if (!onboardingModalOpen || onboardingModalView !== "profiles") {
      return;
    }

    if (authStatus === "member") {
      return;
    }

    closeOnboardingModal();
    openLoginModal();
  }, [
    authStatus,
    closeOnboardingModal,
    onboardingModalOpen,
    onboardingModalView,
    openLoginModal,
  ]);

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
      {shouldRenderOnboardingModal ? (
        <OnboardingPreviewExperience
          mode="modal"
          initialView={onboardingModalView}
          onRequestClose={closeOnboardingModal}
        />
      ) : null}
    </div>
  );
}
