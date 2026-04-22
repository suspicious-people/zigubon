"use client";

import Link from "next/link";
import { User } from "lucide-react";
import { useAuthStore, type SignupStep } from "@/store/auth-store";
import { isSignupModalActive, useUiStore } from "@/store/ui-store";
import { LoginModal } from "@/features/auth/components/LoginModal";
import { SignupModal } from "@/features/auth/components/SignupModal";
import { MyPageModal } from "@/features/profile/components/MyPageModal";

const getCurrentSignupStep = (step: SignupStep): SignupStep => {
  if (step === 2) return 2;
  if (step === 3) return 3;
  return 1;
};

export default function Header() {
  const isLoggedIn = useAuthStore((state) => state.isLoggedIn);
  const authStatus = useAuthStore((state) => state.authStatus);
  const signupStep = useAuthStore((state) => state.signupStep);
  const userId = useAuthStore((state) => state.userId);
  const userRole = useAuthStore((state) => state.userRole);
  const login = useAuthStore((state) => state.login);
  const startSignup = useAuthStore((state) => state.startSignup);
  const logout = useAuthStore((state) => state.logout);
  const activeModal = useUiStore((state) => state.activeModal);
  const openLoginModal = useUiStore((state) => state.openLoginModal);
  const openMyPageModal = useUiStore((state) => state.openMyPageModal);
  const openSignupStepModal = useUiStore((state) => state.openSignupStepModal);
  const closeModal = useUiStore((state) => state.closeModal);

  const isLoginModalOpen = activeModal === "login";
  const isMyPageModalOpen = activeModal === "mypage";
  const isSignupModalOpen = isSignupModalActive(activeModal);

  const handleMemberLogin = (payload: { userId: string; userRole: "USER" | "ADMIN" }) => {
    login(payload);
    closeModal();
  };

  const handleNewSignupStart = (payload: { userId: string }) => {
    startSignup(payload);
    openSignupStepModal(1);
  };

  const handleLogout = () => {
    logout();
    closeModal();
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/10 bg-black/20 px-6 py-4 text-white backdrop-blur-md">
      <nav className="pointer-events-auto mx-auto flex max-w-7xl items-center justify-between">
        <Link href="/main" className="text-xl font-bold tracking-tight text-white/90 transition-colors hover:text-white">
          Earth Project
        </Link>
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
            {authStatus === "social_authed_new" ? (
              <button
                type="button"
                onClick={() => openSignupStepModal(getCurrentSignupStep(signupStep))}
                className="flex items-center gap-2 rounded-full border border-cyan-200/30 bg-cyan-300/15 px-4 py-2 text-sm font-medium text-cyan-100 transition-all hover:bg-cyan-300/25"
              >
                <User className="h-4 w-4" />
                <span>회원가입 계속하기</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={openLoginModal}
                className="flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-white/20"
              >
                <User className="h-4 w-4" />
                <span>로그인</span>
              </button>
            )}
            <LoginModal
              open={isLoginModalOpen}
              onOpenChange={(open) => (open ? openLoginModal() : closeModal())}
              onMemberLogin={handleMemberLogin}
              onNewSignupStart={handleNewSignupStart}
            />
            <SignupModal open={isSignupModalOpen} onOpenChange={(open) => (open ? openSignupStepModal(signupStep) : closeModal())} />
          </div>
        )}
      </nav>
    </header>
  );
}
