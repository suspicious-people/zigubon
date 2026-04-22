"use client";
import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import GlobeVisualization from '@/features/main/components/GlobeVisualization';

export default function MainViewLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  
  useEffect(() => {
    setMounted(true);
  }, []);

  const isLanding = pathname === '/';

  return (
    <div className="relative w-full h-screen overflow-hidden bg-[#0a0f18] text-foreground">
      
      {/* 
        Background 3D Globe with pure CSS Transform for BUTTERY SMOOTH sliding effect 
        We use translate-y instead of height. Modifying height triggers ResizeObserver
        which causes the globe to "teleport" or "jitter" due to WebGL layout recalculations.
      */}
      <div className="absolute inset-x-0 z-0 top-0 h-screen">
        <div className="w-full h-full pointer-events-auto">
          <GlobeVisualization isLanding={isLanding} />
        </div>
        {/* Invisible overlay over the globe for the landing page to strictly block mouse interactions */}
        {isLanding && <div className="absolute inset-0 z-50 pointer-events-auto"></div>}
      </div>

      {/* Host Content Area */}
      <div className="relative z-10 w-full h-full pointer-events-none flex flex-col">
        {children}
      </div>
    </div>
  );
}
