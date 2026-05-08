"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay/dialog";
import { API_BASE_URL } from "@/lib/constants";
import { surfaceSize } from "@/lib/surface-size";
import type { SocialProvider, UserRole } from "@/store/auth-store";

type SocialLoginOption = {
  id: string;
  provider: "naver";
  label: string;
  badge: string;
  userId: string;
  userRole: UserRole;
  signupType: "member" | "new";
  className: string;
  badgeClassName: string;
};

const SOCIAL_LOGIN_OPTIONS: SocialLoginOption[] = [
  {
    id: "naver",
    provider: "naver",
    label: "Naver로 시작하기",
    badge: "N",
    userId: "naver_new_user",
    userRole: "USER",
    signupType: "new",
    className: "bg-[#03C75A] text-white hover:bg-[#02b452]",
    badgeClassName: "bg-white text-[#03C75A]",
  },
];

type LoginModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMemberLogin: (payload: { userId: string; userRole: UserRole }) => void;
  onNewSignupStart: (payload: {
    userId: string;
    provider: Exclude<SocialProvider, "google">;
  }) => void;
};

export function LoginModal({
  open,
  onOpenChange,
  onMemberLogin,
  onNewSignupStart,
}: LoginModalProps) {
  const startSocialLogin = (provider: SocialProvider) => {
    const path = `/api/oauth2/authorization/${provider}`;
    window.location.href = `${API_BASE_URL}${path}`;
  };

  const handleGoogleLogin = () => {
    startSocialLogin("google");
  };

  const handleKakaoLogin = () => {
    startSocialLogin("kakao");
  };

  const handleProviderClick = (option: SocialLoginOption) => {
    if (option.provider === "naver") {
      startSocialLogin("naver");
      return;
    }

    if (option.signupType === "member") {
      onMemberLogin({ userId: option.userId, userRole: option.userRole });
      onOpenChange(false);
      return;
    }

    onNewSignupStart({
      userId: option.userId,
      provider: option.provider,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`${surfaceSize.modalMd} border border-white/20 bg-[#0d1a2f]/95 p-0 text-white shadow-[0_28px_90px_rgba(2,8,22,0.72)] backdrop-blur-xl`}>
        <DialogHeader className="px-8 pb-3 pt-8 text-left">
          <DialogTitle className="text-3xl font-semibold tracking-tight text-white">
            로그인
          </DialogTitle>
          <DialogDescription className="text-base text-white/70">
            소셜 계정으로 빠르게 시작하고 개인화 이슈를 받아보세요.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 px-8 pb-6 pt-3">
          <button
            type="button"
            onClick={handleGoogleLogin}
            className="group flex w-full items-center gap-3 rounded-xl border border-transparent bg-white px-5 py-4 text-left text-base font-semibold text-slate-900 transition-all hover:bg-slate-100"
          >
            <span
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white"
              aria-hidden="true"
            >
              G
            </span>
            <span>Google로 로그인</span>
          </button>
          <button
            type="button"
            onClick={handleKakaoLogin}
            className="group flex w-full items-center gap-3 rounded-xl border border-transparent bg-[#FEE500] px-5 py-4 text-left text-base font-semibold text-[#191919] transition-all hover:bg-[#f4dc00]"
          >
            <span
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#191919] text-sm font-bold text-[#FEE500]"
              aria-hidden="true"
            >
              K
            </span>
            <span>Kakao로 로그인</span>
          </button>
          {SOCIAL_LOGIN_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => handleProviderClick(option)}
              className={`group flex w-full items-center gap-3 rounded-xl border border-transparent px-5 py-4 text-left text-base font-semibold transition-all ${option.className}`}
            >
              <span
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${option.badgeClassName}`}
                aria-hidden="true"
              >
                {option.badge}
              </span>
              <span>{option.label}</span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
