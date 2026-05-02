"use client";

import GlobeVisualization from "@/features/main/components/globe/GlobeVisualization";
import { usePathname } from "next/navigation";

type GlobeStageLayoutProps = {
  children: React.ReactNode;
};

export default function GlobeStageLayout({ children }: GlobeStageLayoutProps) {
  const pathname = usePathname();
  const isLanding = pathname === "/" || pathname === "/onboarding-preview";

  return (
    <div className="relative h-screen w-full overflow-hidden bg-[#0a0f18] text-foreground">
      <div className="absolute top-0 inset-x-0 z-0 h-screen">
        <div className="h-full w-full pointer-events-auto">
          <GlobeVisualization isLanding={isLanding} />
        </div>
        {isLanding ? (
          <div className="pointer-events-auto absolute inset-0 z-50" />
        ) : null}
      </div>
      <div className="pointer-events-none relative z-10 flex h-full w-full flex-col">
        {children}
      </div>
    </div>
  );
}
