"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import BoniModeToggles from "@/components/common/BoniModeToggles";
import FloatingAuthControls from "@/components/common/FloatingAuthControls";
import { LandingOverlay } from "@/features/landing/components/LandingOverlay";
import { InfoModalHost } from "@/features/main/components/modals/InfoModalHost";
import { MainChatbotPanel } from "@/features/main/components/MainChatbotPanel";
import { OnboardingPreviewExperience } from "@/features/onboarding/components/OnboardingPreviewExperience";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth-store";
import { isSignupModalActive, useUiStore } from "@/store/ui-store";

const LANDING_UI_SETTLE_DELAY_MS = 360;

function MainPageContent() {
  const authStatus = useAuthStore((state) => state.authStatus);
  const searchParams = useSearchParams();
  const hasLandingParam = searchParams.get("landing") === "1";
  const landingSettleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const [isLandingOverlayOpen, setIsLandingOverlayOpen] =
    useState(hasLandingParam);
  const [isLandingSettling, setIsLandingSettling] = useState(hasLandingParam);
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
  const isProfileOnboardingView = onboardingModalView === "profile-create";
  const shouldRenderOnboardingModal =
    onboardingModalOpen &&
    (!isProfileOnboardingView || authStatus === "member");
  const isBlockingModalOpen =
    isLandingOverlayOpen ||
    isLandingSettling ||
    shouldRenderOnboardingModal ||
    isSignupModalOpen;

  useEffect(() => {
    if (!onboardingModalOpen || !isProfileOnboardingView) {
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
    isProfileOnboardingView,
    onboardingModalOpen,
    openLoginModal,
  ]);

  const finishLandingOverlay = useCallback(() => {
    setIsLandingOverlayOpen(false);
    setIsLandingSettling(true);

    if (landingSettleTimerRef.current) {
      clearTimeout(landingSettleTimerRef.current);
    }

    landingSettleTimerRef.current = setTimeout(() => {
      setIsLandingSettling(false);
      landingSettleTimerRef.current = null;
    }, LANDING_UI_SETTLE_DELAY_MS);
  }, []);

  useEffect(() => {
    if (!hasLandingParam) return;

    setIsLandingOverlayOpen(true);
    setIsLandingSettling(true);
  }, [hasLandingParam]);

  useEffect(() => {
    return () => {
      if (landingSettleTimerRef.current) {
        clearTimeout(landingSettleTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shouldOpenSignup = params.get("signup") === "1";
    const shouldOpenOnboarding = params.get("onboarding") === "1";

    if (!shouldOpenSignup && !shouldOpenOnboarding) {
      return;
    }

    if (shouldOpenOnboarding) {
      openOnboardingModal();
    }

    if (shouldOpenSignup) {
      openSignupStepModal(signupStep);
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
        <BoniModeToggles
          suppressPersistentTooltip={isLandingOverlayOpen || isLandingSettling}
        />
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
      {isLandingOverlayOpen ? (
        <LandingOverlay onFinished={finishLandingOverlay} />
      ) : null}
    </div>
  );
}

export default function MainPage() {
  return (
    <Suspense
      fallback={<div className="pointer-events-none relative h-full" />}
    >
      <MainPageContent />
    </Suspense>
  );
}
