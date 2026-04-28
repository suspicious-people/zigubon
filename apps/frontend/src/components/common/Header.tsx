"use client";

import Link from "next/link";
import { User } from "lucide-react";
import { Switch } from "@/components/ui/form/switch";
import { useAuthStore } from "@/store/auth-store";
import { isSignupModalActive, useUiStore } from "@/store/ui-store";
import { LoginModal } from "@/features/auth/components/LoginModal";
import { SignupModal } from "@/features/auth/components/SignupModal";
import { MyPageModal } from "@/features/profile/components/MyPageModal";

export default function Header() {
  const isLoggedIn = useAuthStore((state) => state.isLoggedIn);
  const signupStep = useAuthStore((state) => state.signupStep);
  const userId = useAuthStore((state) => state.userId);
  const userRole = useAuthStore((state) => state.userRole);
  const login = useAuthStore((state) => state.login);
  const startSignup = useAuthStore((state) => state.startSignup);
  const logout = useAuthStore((state) => state.logout);
  const activeModal = useUiStore((state) => state.activeModal);
  const voiceModeEnabled = useUiStore((state) => state.voiceModeEnabled);
  const setVoiceModeEnabled = useUiStore((state) => state.setVoiceModeEnabled);
  const openLoginModal = useUiStore((state) => state.openLoginModal);
  const openMyPageModal = useUiStore((state) => state.openMyPageModal);
  const openSignupStepModal = useUiStore((state) => state.openSignupStepModal);
  const closeModal = useUiStore((state) => state.closeModal);

  const isLoginModalOpen = activeModal === "login";
  const isMyPageModalOpen = activeModal === "mypage";
  const isSignupModalOpen = isSignupModalActive(activeModal);

  const handleMemberLogin = (payload: {
    userId: string;
    userRole: "USER" | "ADMIN";
  }) => {
    login(payload);
    closeModal();
  };

  const handleNewSignupStart = (payload: {
    userId: string;
    provider: "google" | "kakao" | "naver";
  }) => {
    startSignup(payload);
    openSignupStepModal(1);
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/bff/auth/logout", {
        method: "POST",
      });
    } finally {
      logout();
      closeModal();
    }
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/10 bg-black/20 px-6 py-4 text-white backdrop-blur-md">
      <nav className="pointer-events-auto mx-auto flex max-w-[90rem] items-center justify-between">
        <Link
          href="/main"
          className="text-xl font-bold tracking-tight text-white/90 transition-colors hover:text-white"
        >
          ZIGU-BON
        </Link>
        <div className="flex items-center gap-2">
          <label
            htmlFor="voice-mode-toggle"
            className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-white/80"
          >
            <span>음성 모드</span>
            <Switch
              id="voice-mode-toggle"
              checked={voiceModeEnabled}
              onCheckedChange={setVoiceModeEnabled}
              aria-label="음성 모드 토글"
            />
          </label>
        {isLoggedIn ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openMyPageModal}
              className="flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-white/20"
            >
              <User className="h-4 w-4" />
              <span>My Page ({userRole ?? "USER"})</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-white/80 transition-all hover:bg-white/15 hover:text-white"
            >
              로그아웃
            </button>
            <MyPageModal
              open={isMyPageModalOpen}
              onOpenChange={(open) => (open ? openMyPageModal() : closeModal())}
              userId={userId}
              userRole={userRole}
            />
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openLoginModal}
              className="flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-white/20"
            >
              <User className="h-4 w-4" />
              <span>로그인</span>
            </button>
            <LoginModal
              open={isLoginModalOpen}
              onOpenChange={(open) => (open ? openLoginModal() : closeModal())}
              onMemberLogin={handleMemberLogin}
              onNewSignupStart={handleNewSignupStart}
            />
            <SignupModal
              open={isSignupModalOpen}
              onOpenChange={(open) =>
                open ? openSignupStepModal(signupStep) : closeModal()
              }
            />
          </div>
        )}
        </div>
      </nav>
    </header>
  );
}
