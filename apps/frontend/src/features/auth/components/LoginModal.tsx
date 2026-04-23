"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/overlay/dialog";
import type { SocialProvider, UserRole } from "@/store/auth-store";

type SocialLoginOption = {
  id: string;
  provider: SocialProvider;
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
    id: "google",
    provider: "google",
    label: "Google로 로그인",
    badge: "G",
    userId: "google_member_user",
    userRole: "USER",
    signupType: "member",
    className: "bg-white text-slate-900 hover:bg-slate-100",
    badgeClassName: "bg-slate-900 text-white",
  },
  {
    id: "kakao",
    provider: "kakao",
    label: "Kakao로 시작하기",
    badge: "K",
    userId: "kakao_new_user",
    userRole: "USER",
    signupType: "new",
    className: "bg-[#FEE500] text-[#191919] hover:bg-[#f4dc00]",
    badgeClassName: "bg-[#191919] text-[#FEE500]",
  },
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
  onNewSignupStart: (payload: { userId: string; provider: Exclude<SocialProvider, "google"> }) => void;
};

export function LoginModal({ open, onOpenChange, onMemberLogin, onNewSignupStart }: LoginModalProps) {
  const handleProviderClick = (option: SocialLoginOption) => {
    if (option.signupType === "member") {
      onMemberLogin({ userId: option.userId, userRole: option.userRole });
      onOpenChange(false);
      return;
    }

    onNewSignupStart({
      userId: option.userId,
      provider: option.provider as Exclude<SocialProvider, "google">,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl border border-white/20 bg-[#0d1a2f]/95 p-0 text-white shadow-[0_28px_90px_rgba(2,8,22,0.72)] backdrop-blur-xl">
        <DialogHeader className="px-8 pb-3 pt-8 text-left">
          <DialogTitle className="text-3xl font-semibold tracking-tight text-white">로그인</DialogTitle>
          <DialogDescription className="text-base text-white/70">
            소셜 계정으로 빠르게 시작하고 개인화 이슈를 받아보세요.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 px-8 pb-6 pt-3">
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
              <span className="flex items-center gap-2">
                <span>{option.label}</span>
                <span className="rounded-full border border-black/15 bg-black/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide">
                  {option.signupType === "member" ? "기존회원" : "신규가입"}
                </span>
              </span>
            </button>
          ))}
        </div>
        <div className="rounded-b-lg border-t border-white/10 bg-white/[0.04] px-8 py-4 text-sm text-white/60">
          카카오/네이버 선택 시 회원가입 모달로 전환되며, 기존 계정 연결 화면을 먼저 확인합니다.
        </div>
      </DialogContent>
    </Dialog>
  );
}
