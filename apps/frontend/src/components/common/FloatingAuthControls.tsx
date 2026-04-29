"use client";

import { LogOut, User } from "lucide-react";
import { Switch } from "@/components/ui/form/switch";
import { LoginModal } from "@/features/auth/components/LoginModal";
import { SignupModal } from "@/features/auth/components/SignupModal";
import { MyPageModal } from "@/features/profile/components/MyPageModal";
import { API_BASE_URL } from "@/lib/constants";
import { useAuthStore } from "@/store/auth-store";
import { isSignupModalActive, useUiStore } from "@/store/ui-store";

export default function FloatingAuthControls() {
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
  const speechAnswerEnabled = useUiStore((state) => state.speechAnswerEnabled);
  const setSpeechAnswerEnabled = useUiStore(
    (state) => state.setSpeechAnswerEnabled,
  );
  const requestSpeechAnswerPreview = useUiStore(
    (state) => state.requestSpeechAnswerPreview,
  );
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
      await fetch(`${API_BASE_URL}/api/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } finally {
      logout();
      closeModal();
    }
  };

  const handleSpeechAnswerToggle = (enabled: boolean) => {
    setSpeechAnswerEnabled(enabled);

    if (enabled) {
      requestSpeechAnswerPreview();
    }
  };

  return (
    <div className="pointer-events-auto fixed right-4 top-4 z-[80] flex items-center gap-2 text-white">
      <div className="flex items-center gap-2">
        <label
          htmlFor="floating-voice-mode-toggle"
          className="flex h-10 items-center gap-2 rounded-full border border-white/12 bg-black/20 px-3 text-xs font-medium text-white/80 shadow-[0_10px_28px_rgba(0,0,0,0.18)] backdrop-blur-md"
        >
          <span className="hidden sm:inline">음성 모드</span>
          <span className="sm:hidden">음성</span>
          <Switch
            id="floating-voice-mode-toggle"
            checked={voiceModeEnabled}
            onCheckedChange={setVoiceModeEnabled}
            aria-label="음성 모드 토글"
          />
        </label>
        <label
          htmlFor="floating-speech-answer-toggle"
          className="flex h-10 items-center gap-2 rounded-full border border-white/12 bg-black/20 px-3 text-xs font-medium text-white/80 shadow-[0_10px_28px_rgba(0,0,0,0.18)] backdrop-blur-md"
          title="챗봇 답변을 음성으로 들려줍니다."
        >
          <span className="hidden sm:inline">음성 답변</span>
          <span className="sm:hidden">답변</span>
          <Switch
            id="floating-speech-answer-toggle"
            checked={speechAnswerEnabled}
            onCheckedChange={handleSpeechAnswerToggle}
            aria-label="음성 답변 토글"
          />
        </label>
      </div>
      {isLoggedIn ? (
        <>
          <button
            type="button"
            onClick={openMyPageModal}
            className="flex h-10 items-center gap-2 rounded-full border border-white/12 bg-black/24 px-3 text-xs font-medium text-white/88 shadow-[0_10px_28px_rgba(0,0,0,0.22)] backdrop-blur-md transition-colors hover:bg-white/12 hover:text-white"
          >
            <User className="h-4 w-4" />
            <span className="hidden sm:inline">My Page</span>
            <span className="hidden text-white/52 lg:inline">
              {userRole ?? "USER"}
            </span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="로그아웃"
            title="로그아웃"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/12 bg-black/18 text-white/72 shadow-[0_10px_28px_rgba(0,0,0,0.18)] backdrop-blur-md transition-colors hover:bg-white/12 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
          <MyPageModal
            open={isMyPageModalOpen}
            onOpenChange={(open) => (open ? openMyPageModal() : closeModal())}
            userId={userId}
            userRole={userRole}
          />
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={openLoginModal}
            className="flex h-10 items-center gap-2 rounded-full border border-white/12 bg-black/24 px-3 text-xs font-medium text-white/88 shadow-[0_10px_28px_rgba(0,0,0,0.22)] backdrop-blur-md transition-colors hover:bg-white/12 hover:text-white"
          >
            <User className="h-4 w-4" />
            로그인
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
        </>
      )}
    </div>
  );
}
