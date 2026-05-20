"use client";

import { MoonButtonOrb3D } from "@/components/common/MoonButtonOrb3D";
import { cn } from "@/lib/utils";

type BonyMoonOrbProps = {
  audioLevel?: number;
  className?: string;
  isSpeaking?: boolean;
  variant?: "docked" | "floating";
};

export function BonyMoonOrb({
  audioLevel = 0,
  className,
  isSpeaking = false,
  variant = "floating",
}: BonyMoonOrbProps) {
  const isFloating = variant === "floating";
  const speechLevel = isSpeaking ? Math.max(0.12, Math.min(1, audioLevel)) : 0;
  const speechScale = 1 + speechLevel * (isFloating ? 0.18 : 0.13);

  return (
    <span
      aria-hidden="true"
      style={{
        filter: isSpeaking
          ? `brightness(${1 + speechLevel * 0.2}) saturate(${1 + speechLevel * 0.18})`
          : undefined,
        transform: `scale(${speechScale})`,
      }}
      className={cn(
        "relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-[box-shadow,filter,transform] duration-75 ease-out group-focus-visible:ring-2 group-focus-visible:ring-primary/35",
        className,
      )}
    >
      <span
        className="pointer-events-none absolute inset-[-1rem] rounded-full border border-white/24 opacity-90 transition-[opacity,transform] duration-75 group-hover:opacity-100"
        style={{
          opacity: isSpeaking ? 0.72 + speechLevel * 0.28 : undefined,
          transform: `scale(${1 + speechLevel * 0.18})`,
        }}
      />
      <span
        className="pointer-events-none absolute inset-[-0.72rem] rounded-full border border-white/12 opacity-55 transition-[opacity,transform] duration-75 group-hover:opacity-75"
        style={{
          opacity: isSpeaking ? 0.45 + speechLevel * 0.3 : undefined,
          transform: `scale(${1 + speechLevel * 0.1})`,
        }}
      />
      <span
        className={cn(
          "relative h-full w-full rounded-full",
          isFloating
            ? "scale-110 brightness-110 drop-shadow-[0_0_10px_rgba(255,255,255,0.78)]"
            : "scale-100 brightness-105 drop-shadow-[0_0_8px_rgba(255,255,255,0.38)]",
        )}
      >
        <MoonButtonOrb3D glow={isFloating ? "floating" : "docked"} />
        <span className="pointer-events-none absolute inset-[0.08rem] rounded-full ring-1 ring-white/10" />
      </span>
    </span>
  );
}
