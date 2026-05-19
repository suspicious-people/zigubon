"use client";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay/dialog";
import { LogIn, X } from "lucide-react";
import { API_BASE_URL } from "@/lib/constants";
import { surfaceSize } from "@/lib/surface-size";
import { cn } from "@/lib/utils";
import type { SocialProvider, UserRole } from "@/store/auth-store";

type SocialLoginOption = {
  id: string;
  provider: "naver";
  label: string;
  badge: string;
  userId: string;
  userRole: UserRole;
  signupType: "member" | "new";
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
    badgeClassName: "bg-[#03C75A] text-white",
  },
];
const loginInteractivePanelClassName =
  "rounded-[1.35rem] border border-transparent bg-white/[0.055] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_14px_34px_rgba(2,8,23,0.14)] ring-1 ring-white/7 backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:border-transparent hover:bg-cyan-100/[0.09] hover:shadow-[0_20px_46px_rgba(8,145,178,0.13)]";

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
      <DialogContent
        showCloseButton={false}
        overlayClassName="bg-slate-950/24 backdrop-blur-[1.5px]"
        className={cn(
          surfaceSize.modalMd,
          "w-[min(36rem,calc(100vw-32px))] gap-0 overflow-hidden rounded-[1.65rem] border border-transparent bg-slate-950/[0.34] p-0 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_28px_90px_rgba(2,8,23,0.42),0_0_48px_rgba(103,232,249,0.14)] ring-1 ring-white/12 backdrop-blur-2xl",
        )}
        style={{
          backgroundImage:
            "radial-gradient(circle at 0% 0%, rgba(255,255,255,0.18), rgba(255,255,255,0.08) 18%, transparent 42%)",
        }}
      >
        <DialogHeader
          className={cn(
            "px-8 py-4 text-left",
            "border-b border-transparent bg-white/[0.04]",
          )}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-100/28 bg-cyan-100/9 text-cyan-50/76 shadow-[0_0_18px_rgba(103,232,249,0.12)]">
                <LogIn className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <DialogTitle className="text-lg font-bold tracking-tight text-white drop-shadow-[0_0_14px_rgba(255,255,255,0.12)] sm:text-xl">
                  로그인
                </DialogTitle>
                <DialogDescription className="mt-1 whitespace-nowrap text-[0.8125rem] leading-none text-white/64">
                  소셜 계정으로 빠르게 시작하고 개인화 이슈를 받아보세요.
                </DialogDescription>
              </div>
            </div>
            <DialogClose className="inline-flex shrink-0 items-center justify-center p-2 text-cyan-50/72 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200/45">
              <X className="h-4 w-4" />
              <span className="sr-only">닫기</span>
            </DialogClose>
          </div>
        </DialogHeader>
        <div className="space-y-3 bg-slate-950/[0.08] px-8 py-6">
          <button
            type="button"
            onClick={handleGoogleLogin}
            className={cn(
              loginInteractivePanelClassName,
              "group flex w-full items-center gap-4 px-5 py-4 text-left text-base font-semibold",
            )}
          >
            <span
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/14 bg-white text-sm font-bold text-slate-900"
              aria-hidden="true"
            >
              G
            </span>
            <span className="text-white/92">Google로 로그인</span>
          </button>
          <button
            type="button"
            onClick={handleKakaoLogin}
            className={cn(
              loginInteractivePanelClassName,
              "group flex w-full items-center gap-4 px-5 py-4 text-left text-base font-semibold",
            )}
          >
            <span
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#191919] text-sm font-bold text-[#FEE500]"
              aria-hidden="true"
            >
              K
            </span>
            <span className="text-white/92">Kakao로 로그인</span>
          </button>
          {SOCIAL_LOGIN_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => handleProviderClick(option)}
              className={cn(
                loginInteractivePanelClassName,
                "group flex w-full items-center gap-4 px-5 py-4 text-left text-base font-semibold",
              )}
            >
              <span
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${option.badgeClassName}`}
                aria-hidden="true"
              >
                {option.badge}
              </span>
              <span className="text-white/92">{option.label}</span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
