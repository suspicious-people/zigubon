"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import LandingPingStatus from "@/components/landing-ping-status";

export default function HomePage() {
  const router = useRouter();

  // 스페이스바 입력 감지하여 메인 페이지로 이동
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault(); // 스크롤 등 기본 동작 방지
        router.push("/main");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [router]);

  return (
    <>
      {/* 상태 표시 (서버 연동 상태 등) - 우측 상단으로 이동 */}
      <div className="absolute top-6 right-6 z-30 pointer-events-auto">
        <LandingPingStatus />
      </div>

      {/* 메인 히어로 컨텐츠 */}
      <div className="relative z-10 flex flex-col items-center justify-start pt-[20vh] md:pt-[15vh] w-full h-full pointer-events-none">
        <h2 className="text-white/90 font-bold tracking-[0.3em] font-sans text-lg md:text-2xl mb-1 text-center drop-shadow-md">
          지구를 구석구석 본다
        </h2>
        
        <h1 
          className="text-white font-extrabold text-[4.5rem] sm:text-7xl md:text-9xl lg:text-[11rem] tracking-tighter text-center leading-none" 
          style={{ textShadow: "0 0 40px rgba(255,255,255,0.4)" }}
        >
          ZIGU-BON
        </h1>
        
        <div className="mt-4 mb-8">
          <p className="text-white font-bold tracking-[0.5em] text-xs md:text-sm lg:text-base drop-shadow-md">
            SEE THE EARTH
          </p>
        </div>

        {/* 중앙 진입 버튼 */}
        <div className="pointer-events-auto flex flex-col items-center mt-6">
          <Link 
            href="/main" 
            className="group relative flex items-center justify-center px-10 py-4 md:px-16 md:py-5 bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/30 rounded-full transition-all duration-300 shadow-[0_0_30px_rgba(255,255,255,0.15)] hover:shadow-[0_0_50px_rgba(255,255,255,0.3)] hover:-translate-y-1 overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-in-out"></div>
            <span className="relative text-white font-bold text-xl md:text-2xl tracking-widest drop-shadow-md transition-transform group-hover:scale-105">
              START EXPLORING
            </span>
          </Link>
          
          <div className="mt-6 flex items-center justify-center text-white/60 text-xs md:text-sm tracking-widest uppercase animate-pulse">
            <span>Press</span> 
            <kbd className="px-3 py-1.5 mx-2 rounded-lg bg-white/10 border border-white/20 font-mono font-bold text-[11px] shadow-sm">SPACE</kbd> 
            <span>to begin</span>
          </div>
        </div>
      </div>
    </>
  );
}
