"use client";

import type { ReactNode } from "react";

type OnboardingCockpitFrameProps = {
  children: ReactNode;
};

export function OnboardingCockpitFrame({
  children,
}: OnboardingCockpitFrameProps) {
  return (
    <section className="pointer-events-auto relative h-screen w-full overflow-hidden text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(14,165,233,0.08),transparent_34%),linear-gradient(90deg,rgba(1,7,16,0.72),transparent_24%,transparent_76%,rgba(1,7,16,0.72))]" />

      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        viewBox="0 0 1280 720"
        preserveAspectRatio="none"
      >
        <defs>
          <filter
            id="cockpitLineGlow"
            x="-30%"
            y="-30%"
            width="160%"
            height="160%"
          >
            <feGaussianBlur stdDeviation="2.4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id="cockpitPanelFill" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="rgba(125,211,252,0.2)" />
            <stop offset="0.55" stopColor="rgba(8,47,73,0.1)" />
            <stop offset="1" stopColor="rgba(2,6,23,0.02)" />
          </linearGradient>
        </defs>
        <path
          d="M82 104 L145 34 L318 52 L360 88 L920 88 L962 52 L1135 34 L1198 104"
          fill="none"
          stroke="rgba(207,250,254,0.72)"
          strokeWidth="1.2"
          vectorEffect="non-scaling-stroke"
          filter="url(#cockpitLineGlow)"
        />
        <path
          d="M48 102 L92 126 L92 290 L118 323 L92 356 L92 514 L48 598 Z"
          fill="url(#cockpitPanelFill)"
          stroke="rgba(125,211,252,0.34)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d="M1232 102 L1188 126 L1188 290 L1162 323 L1188 356 L1188 514 L1232 598 Z"
          fill="url(#cockpitPanelFill)"
          stroke="rgba(125,211,252,0.34)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      <div
        aria-hidden="true"
        className="absolute left-[2.8vw] top-[2.4vh] h-[34vh] w-[26vw] border-l border-t border-cyan-100/62 shadow-[0_0_22px_rgba(186,230,253,0.22)]"
        style={{
          clipPath:
            "polygon(0 0, 100% 0, 75% 16%, 36% 11%, 19% 100%, 0 86%)",
        }}
      />
      <div
        aria-hidden="true"
        className="absolute right-[2.8vw] top-[2.4vh] h-[34vh] w-[26vw] border-r border-t border-cyan-100/62 shadow-[0_0_22px_rgba(186,230,253,0.22)]"
        style={{
          clipPath:
            "polygon(0 0, 100% 0, 100% 86%, 81% 100%, 64% 11%, 25% 16%)",
        }}
      />
      <div
        aria-hidden="true"
        className="absolute bottom-[3.2vh] left-[3vw] h-[22vh] w-[34vw] border-b border-l border-cyan-100/58 shadow-[0_0_24px_rgba(186,230,253,0.2)]"
        style={{
          clipPath:
            "polygon(0 0, 13% 16%, 26% 74%, 84% 74%, 91% 62%, 100% 100%, 0 100%)",
        }}
      />
      <div
        aria-hidden="true"
        className="absolute bottom-[3.2vh] right-[3vw] h-[22vh] w-[34vw] border-b border-r border-cyan-100/58 shadow-[0_0_24px_rgba(186,230,253,0.2)]"
        style={{
          clipPath:
            "polygon(0 100%, 9% 62%, 16% 74%, 74% 74%, 87% 16%, 100% 0, 100% 100%)",
        }}
      />

      <div
        aria-hidden="true"
        className="absolute left-[1.8vw] top-[14vh] h-[69vh] w-[7.2vw] border-y border-l border-cyan-100/48 bg-cyan-950/12 shadow-[inset_0_0_42px_rgba(125,211,252,0.08),0_0_18px_rgba(186,230,253,0.14)]"
        style={{
          clipPath:
            "polygon(0 0, 78% 8%, 78% 39%, 100% 45%, 78% 51%, 78% 92%, 0 100%)",
        }}
      />
      <div
        aria-hidden="true"
        className="absolute right-[1.8vw] top-[14vh] h-[69vh] w-[7.2vw] border-y border-r border-cyan-100/48 bg-cyan-950/12 shadow-[inset_0_0_42px_rgba(125,211,252,0.08),0_0_18px_rgba(186,230,253,0.14)]"
        style={{
          clipPath:
            "polygon(100% 0, 22% 8%, 22% 39%, 0 45%, 22% 51%, 22% 92%, 100% 100%)",
        }}
      />

      <div
        aria-hidden="true"
        className="absolute inset-x-[10vw] top-[1.2vh] h-[15vh] border-t border-cyan-100/62 bg-cyan-950/[0.06] shadow-[inset_0_0_36px_rgba(125,211,252,0.08),0_0_26px_rgba(186,230,253,0.24)]"
        style={{
          clipPath:
            "polygon(0 0, 100% 0, 92% 48%, 61% 48%, 56% 100%, 44% 100%, 39% 48%, 8% 48%)",
        }}
      />
      <div
        className="absolute left-1/2 top-[2.4vh] z-20 flex h-[6.8vh] min-h-12 w-[min(46vw,520px)] -translate-x-1/2 items-center justify-center border border-cyan-100/52 bg-slate-950/42 px-7 text-center text-2xl font-semibold tracking-tight text-cyan-50 shadow-[inset_0_0_28px_rgba(125,211,252,0.12),0_0_30px_rgba(186,230,253,0.22)] backdrop-blur-md sm:text-3xl"
        style={{
          clipPath:
            "polygon(8% 0, 92% 0, 100% 50%, 92% 100%, 62% 100%, 57% 86%, 43% 86%, 38% 100%, 8% 100%, 0 50%)",
        }}
      >
        Welcome to ZiguBon
      </div>

      <div
        className="absolute inset-0 shadow-[inset_0_0_90px_rgba(125,211,252,0.09)]"
      />
      <div className="relative z-10 flex h-full items-center justify-center px-[2vw] pb-[4vh] pt-[8vh]">
        {children}
      </div>
    </section>
  );
}
