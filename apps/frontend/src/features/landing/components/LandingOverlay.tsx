"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  LANDING_APPROACH_START_EVENT,
  LANDING_COMPLETE_EVENT,
  LANDING_ENTRY_STORAGE_KEY,
  LANDING_INTRO_READY_DELAY_MS,
  LANDING_MAIN_ROUTE_DELAY_MS,
  LANDING_VIEW_READY_EVENT,
} from "@/features/landing/lib/landing.constants";
import { cn } from "@/lib/utils";

type LandingOverlayProps = {
  onFinished?: () => void;
};

type LandingReadyWindow = Window & {
  __zigubonLandingViewReady?: boolean;
};

function getLandingViewReadySnapshot() {
  if (typeof window === "undefined") return false;

  return Boolean((window as LandingReadyWindow).__zigubonLandingViewReady);
}

export function LandingOverlay({ onFinished }: LandingOverlayProps) {
  const readyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const routeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasLaunchedRef = useRef(false);
  const [isIntroReady, setIsIntroReady] = useState(false);
  const [isViewReady, setIsViewReady] = useState(getLandingViewReadySnapshot);
  const [isLaunching, setIsLaunching] = useState(false);
  const isReady = isIntroReady && isViewReady;

  useEffect(() => {
    readyTimerRef.current = setTimeout(() => {
      setIsIntroReady(true);
      readyTimerRef.current = null;
    }, LANDING_INTRO_READY_DELAY_MS);

    return () => {
      if (readyTimerRef.current) {
        clearTimeout(readyTimerRef.current);
      }
      if (routeTimerRef.current) {
        clearTimeout(routeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handleLandingViewReady = () => setIsViewReady(true);

    window.addEventListener(LANDING_VIEW_READY_EVENT, handleLandingViewReady);
    if (getLandingViewReadySnapshot()) {
      setIsViewReady(true);
    }

    return () => {
      window.removeEventListener(
        LANDING_VIEW_READY_EVENT,
        handleLandingViewReady,
      );
    };
  }, []);

  const startExploring = useCallback(() => {
    if (!isReady || hasLaunchedRef.current) return;

    hasLaunchedRef.current = true;
    setIsLaunching(true);
    window.sessionStorage.setItem(
      LANDING_ENTRY_STORAGE_KEY,
      String(Date.now()),
    );
    window.dispatchEvent(new Event(LANDING_APPROACH_START_EVENT));
    routeTimerRef.current = setTimeout(() => {
      routeTimerRef.current = null;
      window.dispatchEvent(new Event(LANDING_COMPLETE_EVENT));
      window.history.replaceState(null, "", "/main");
      onFinished?.();
    }, LANDING_MAIN_ROUTE_DELAY_MS);
  }, [isReady, onFinished]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" && event.code !== "Enter") return;
      event.preventDefault();
      startExploring();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [startExploring]);

  return (
    <div
      className={cn(
        "pointer-events-auto absolute inset-0 z-[70] overflow-hidden text-white",
        isLaunching && "landing-launching",
      )}
    >
      <div className="landing-hero-content">
        <h2 className="landing-kicker">지구를 구석구석 본다</h2>

        <h1 className="landing-title">ZIGU-BON</h1>

        <div className="landing-action-stack">
          <button
            type="button"
            disabled={!isReady || isLaunching}
            onClick={startExploring}
            className={cn(
              "landing-start-button group",
              isReady && !isLaunching && "is-ready",
            )}
            aria-label="탐사 시작"
          >
            <span className="landing-button-sheen" aria-hidden="true" />
            <span className="landing-button-text">START EXPLORING</span>
          </button>

          <div className="landing-space-hint">
            <span>{isReady ? "Press" : "Preparing"}</span>
            <kbd>{isReady ? "SPACE" : "..."}</kbd>
            <span>{isReady ? "to begin" : "earth view"}</span>
          </div>
        </div>
      </div>

      <style>{`
        .landing-hero-content {
          pointer-events: none;
          position: relative;
          z-index: 10;
          display: flex;
          width: 100%;
          height: 100%;
          flex-direction: column;
          align-items: center;
          justify-content: flex-start;
          padding-top: 140px;
          text-align: center;
          transition:
            opacity 360ms ease,
            transform 360ms ease;
        }

        .landing-kicker {
          margin: 0 0 0.18rem;
          color: rgba(255, 255, 255, 0.98);
          font-size: clamp(0.93rem, 1.41vw, 1.35rem);
          font-weight: 800;
          letter-spacing: 0.3em;
          line-height: 1.25;
          text-shadow:
            0 0 10px rgba(255, 255, 255, 0.95),
            0 0 28px rgba(255, 255, 255, 0.72),
            0 0 56px rgba(255, 255, 255, 0.42);
        }

        .landing-title {
          margin: 0;
          color: #ffffff;
          font-size: clamp(2.7rem, 7.2vw, 6.6rem);
          font-weight: 950;
          letter-spacing: -0.04em;
          line-height: 0.88;
          text-shadow:
            0 0 18px rgba(255, 255, 255, 0.96),
            0 0 48px rgba(255, 255, 255, 0.72),
            0 0 96px rgba(255, 255, 255, 0.42),
            0 0 136px rgba(255, 255, 255, 0.26);
        }

        .landing-action-stack {
          pointer-events: auto;
          display: flex;
          flex-direction: column;
          align-items: center;
          margin-top: clamp(15.65rem, calc(7vh + 12.5rem), 17.25rem);
        }

        .landing-start-button {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          min-width: min(20rem, calc(100vw - 3rem));
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.3);
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.1);
          padding: clamp(0.95rem, 1.6vh, 1.25rem) clamp(2.5rem, 4.8vw, 4rem);
          box-shadow:
            0 0 30px rgba(255, 255, 255, 0.15),
            inset 0 1px 0 rgba(255, 255, 255, 0.16);
          backdrop-filter: blur(14px);
          color: rgba(255, 255, 255, 0.58);
          cursor: wait;
          transition:
            transform 300ms ease,
            background 300ms ease,
            box-shadow 300ms ease,
            color 300ms ease,
            border-color 300ms ease;
        }

        .landing-start-button.is-ready {
          color: #ffffff;
          cursor: pointer;
        }

        .landing-start-button.is-ready:hover {
          border-color: rgba(255, 255, 255, 0.42);
          background: rgba(255, 255, 255, 0.2);
          box-shadow: 0 0 50px rgba(255, 255, 255, 0.3);
          transform: translateY(-0.25rem);
        }

        .landing-button-sheen {
          position: absolute;
          inset: 0;
          background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.1), transparent);
          transform: translateX(-110%);
          transition: transform 1000ms ease-in-out;
        }

        .landing-start-button.is-ready:hover .landing-button-sheen {
          transform: translateX(110%);
        }

        .landing-button-text {
          position: relative;
          font-size: clamp(1.15rem, 1.55vw, 1.5rem);
          font-weight: 900;
          letter-spacing: 0.13em;
          text-shadow: 0 0 14px rgba(255, 255, 255, 0.36);
          transition: transform 300ms ease;
        }

        .landing-start-button.is-ready:hover .landing-button-text {
          transform: scale(1.04);
        }

        .landing-space-hint {
          display: flex;
          align-items: center;
          justify-content: center;
          margin-top: 1.5rem;
          color: rgba(255, 255, 255, 0.6);
          font-size: clamp(0.72rem, 0.95vw, 0.92rem);
          font-weight: 700;
          letter-spacing: 0.12em;
          text-transform: uppercase;
          animation: landingHintPulse 1800ms ease-in-out infinite;
        }

        .landing-space-hint kbd {
          min-width: 4.7rem;
          margin: 0 0.5rem;
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: 0.5rem;
          background: rgba(255, 255, 255, 0.1);
          padding: 0.38rem 0.75rem;
          box-shadow: 0 4px 18px rgba(0, 0, 0, 0.16);
          color: rgba(255, 255, 255, 0.88);
          font-family: var(--font-geist-mono, ui-monospace, SFMono-Regular, Consolas, monospace);
          font-size: 0.72rem;
          font-weight: 900;
        }

        .landing-launching .landing-hero-content {
          opacity: 0;
          transform: scale(1.04);
        }

        @keyframes landingHintPulse {
          0%, 100% {
            opacity: 0.7;
          }
          50% {
            opacity: 1;
          }
        }

        @media (max-width: 768px) {
          .landing-hero-content {
            padding-top: 140px;
          }

          .landing-kicker {
            letter-spacing: 0.22em;
          }

          .landing-title {
            font-size: clamp(2.1rem, 8.5vw, 3.5rem);
          }

          .landing-action-stack {
            margin-top: 14.8rem;
          }

        }
      `}</style>
    </div>
  );
}
