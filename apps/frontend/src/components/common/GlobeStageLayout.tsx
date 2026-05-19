"use client";

import GlobeVisualization from "@/features/main/components/globe/GlobeVisualization";
import {
  LANDING_APPROACH_START_EVENT,
  LANDING_COMPLETE_EVENT,
} from "@/features/landing/lib/landing.constants";
import { useUiStore } from "@/store/ui-store";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type GlobeStageLayoutProps = {
  children: React.ReactNode;
};

function GlobeStageShell({
  children,
  stage,
}: GlobeStageLayoutProps & {
  stage?: React.ReactNode;
}) {
  return (
    <div className="relative h-screen w-full overflow-hidden bg-[#0a0f18] text-foreground">
      {stage}
      <div className="pointer-events-none relative z-10 flex h-full w-full flex-col">
        {children}
      </div>
    </div>
  );
}

function getMainLandingRequest() {
  if (typeof window === "undefined") return false;

  return (
    window.location.pathname === "/main" &&
    new URLSearchParams(window.location.search).get("landing") === "1"
  );
}

export default function GlobeStageLayout({ children }: GlobeStageLayoutProps) {
  const pathname = usePathname();
  const onboardingModalOpen = useUiStore((state) => state.onboardingModalOpen);
  const [hasMainLandingRequest, setHasMainLandingRequest] = useState(false);
  const [isMainLandingFinished, setIsMainLandingFinished] = useState(false);
  const isMainLanding = hasMainLandingRequest && !isMainLandingFinished;
  const isHomeLanding = pathname === "/" || isMainLanding;
  const isLanding =
    pathname === "/" || pathname === "/onboarding-preview" || isMainLanding;
  const [landingApproachActive, setLandingApproachActive] = useState(false);

  useEffect(() => {
    setHasMainLandingRequest(getMainLandingRequest());
  }, [pathname]);

  useEffect(() => {
    setLandingApproachActive(false);
    setIsMainLandingFinished(false);
  }, [hasMainLandingRequest, pathname]);

  useEffect(() => {
    if (!isHomeLanding) return;

    const handleLandingApproachStart = () => {
      setLandingApproachActive(true);
    };

    window.addEventListener(
      LANDING_APPROACH_START_EVENT,
      handleLandingApproachStart,
    );
    return () => {
      window.removeEventListener(
        LANDING_APPROACH_START_EVENT,
        handleLandingApproachStart,
      );
    };
  }, [isHomeLanding]);

  useEffect(() => {
    if (!hasMainLandingRequest) return;

    const handleLandingComplete = () => {
      setIsMainLandingFinished(true);
    };

    window.addEventListener(LANDING_COMPLETE_EVENT, handleLandingComplete);
    return () => {
      window.removeEventListener(LANDING_COMPLETE_EVENT, handleLandingComplete);
    };
  }, [hasMainLandingRequest]);

  const stage = (
    <>
      <div className="absolute top-0 inset-x-0 z-0 h-screen">
        <div className="h-full w-full pointer-events-auto">
          <GlobeVisualization
            isLanding={isLanding}
            landingVariant={isHomeLanding ? "home" : "default"}
            landingApproachActive={isHomeLanding && landingApproachActive}
            hideInterface={onboardingModalOpen}
          />
        </div>
        {isLanding ? (
          <div className="pointer-events-auto absolute inset-0 z-50" />
        ) : null}
      </div>
    </>
  );

  return <GlobeStageShell stage={stage}>{children}</GlobeStageShell>;
}
