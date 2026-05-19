"use client";

import { MoonButtonOrb3D } from "@/components/common/MoonButtonOrb3D";
import { cn } from "@/lib/utils";

type BonyMoonOrbProps = {
  className?: string;
  variant?: "docked" | "floating";
};

export function BonyMoonOrb({
  className,
  variant = "floating",
}: BonyMoonOrbProps) {
  const isFloating = variant === "floating";

  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-[box-shadow,transform] duration-500 ease-out group-focus-visible:ring-2 group-focus-visible:ring-primary/35",
        className,
      )}
    >
      <span className="pointer-events-none absolute inset-[-1rem] rounded-full border border-white/24 opacity-90 transition-opacity duration-500 group-hover:opacity-100" />
      <span className="pointer-events-none absolute inset-[-0.72rem] rounded-full border border-white/12 opacity-55 transition-opacity duration-500 group-hover:opacity-75" />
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
