import GlobeVisualization from "@/components/globe";
import LandingPingStatus from "@/components/landing-ping-status";
import Link from "next/link";

export default function HomePage() {
  return (
    <main className="relative w-full h-screen bg-[#0a0f18] overflow-hidden flex flex-col items-center justify-center">
      
      {/* Background Globe Wrapper - placed so its center is near the bottom of the screen */}
      <div className="absolute top-0 inset-x-0 h-[170vh] md:h-[180vh] lg:h-[200vh] z-0 pointer-events-auto">
        <GlobeVisualization isLanding={true} />
        {/* Invisible overlay over the globe to strictly block all mouse interactions (drag/scroll/click) */}
        <div className="absolute inset-0 z-50 pointer-events-auto"></div>
      </div>

      {/* Hero Content */}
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
        
        <div className="mt-6">
          <p className="text-white font-bold tracking-[0.5em] text-xs md:text-sm lg:text-base drop-shadow-md">
            SEE THE EARTH
          </p>
        </div>

        <LandingPingStatus />
      </div>

      {/* A406 Button */}
      <div className="absolute bottom-8 right-8 md:bottom-12 md:right-12 z-20">
        <Link 
          href="/globe" 
          className="group relative flex items-center justify-center px-6 py-3 md:px-10 md:py-4 bg-[#141525]/80 hover:bg-[#1a1b2e] backdrop-blur-md border border-indigo-500/40 rounded-2xl md:rounded-3xl transition-all duration-300 shadow-2xl overflow-hidden"
        >
          <div className="absolute inset-0 bg-gradient-to-r from-indigo-500/20 to-purple-500/20 opacity-0 group-hover:opacity-100 transition-opacity"></div>
          <span className="relative text-white font-bold text-lg md:text-3xl tracking-widest drop-shadow-md transition-transform group-hover:scale-105">
            A406
          </span>
        </Link>
      </div>
      
    </main>
  );
}
