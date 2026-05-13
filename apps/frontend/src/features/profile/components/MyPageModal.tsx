"use client";

import {
  AlertCircle,
  CheckCircle2,
  CircleOff,
  Chrome,
  LoaderCircle,
  MessageCircle,
  Plus,
  Search,
  ShieldCheck,
  Unlink,
} from "lucide-react";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay/dialog";
import { cn } from "@/lib/utils";
import { useProfileSummary } from "@/features/profile/hooks";
import { toast } from "@/hooks/use-toast";
import { API_BASE_URL } from "@/lib/constants";
import { OnboardingPreferencesSection } from "@/features/profile/components/OnboardingPreferencesSection";
import type {
  SocialAccountStatus,
  SocialProviderKey,
} from "@/features/profile/types";
import {
  modalAccentIconBadgeClassName,
  modalSurfaceMutedClassName,
} from "@/components/ui/overlay/modal-styles";

type MyPageModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const SOCIAL_PROVIDER_LABELS: Record<SocialProviderKey, string> = {
  google: "구글",
  kakao: "카카오",
  naver: "네이버",
};

const SOCIAL_PROVIDER_META = {
  google: {
    icon: Chrome,
    textClass: "text-primary",
    activeClasses:
      "border-white/12 bg-muted/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]",
    iconContainerActive:
      "border border-primary/24 bg-primary/12 text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]",
    buttonActive:
      "border-primary/30 bg-primary/12 text-primary hover:border-primary/40 hover:bg-primary/20",
  },
  kakao: {
    icon: MessageCircle,
    textClass: "text-[#FEE500]",
    activeClasses:
      "border-white/12 bg-muted/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]",
    iconContainerActive:
      "bg-[#FEE500] text-[#191919] shadow-[0_0_20px_rgba(254,229,0,0.3)]",
    buttonActive:
      "border-[#FEE500]/20 bg-[#FEE500]/10 text-[#FEE500] hover:bg-[#FEE500]/20 hover:border-[#FEE500]/30",
  },
  naver: {
    icon: Search,
    textClass: "text-[#03C75A]",
    activeClasses:
      "border-white/12 bg-muted/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]",
    iconContainerActive:
      "bg-[#03C75A] text-white shadow-[0_0_20px_rgba(3,199,90,0.3)]",
    buttonActive:
      "border-[#03C75A]/20 bg-[#03C75A]/10 text-[#03C75A] hover:bg-[#03C75A]/20 hover:border-[#03C75A]/30",
  },
} as const;

const SOCIAL_PROVIDER_ORDER: SocialProviderKey[] = ["google", "kakao", "naver"];

function resolveProviderStatus(
  socialAccounts: SocialAccountStatus[] | undefined,
  provider: SocialProviderKey,
) {
  return socialAccounts?.find((account) => account.provider === provider);
}

function resolveNickname(nickname: string | null | undefined) {
  const value = nickname?.trim();
  if (!value) return null;
  return value;
}

export function MyPageModal({ open, onOpenChange }: MyPageModalProps) {
  const { profile, loading, error, unlinkProvider } = useProfileSummary(open);
  const [busyProvider, setBusyProvider] = useState<SocialProviderKey | null>(
    null,
  );
  const linkedCount =
    profile?.socialAccounts.filter((account) => account.linked).length ?? 0;

  const handleLink = (provider: SocialProviderKey) => {
    setBusyProvider(provider);
    window.location.href = `${API_BASE_URL}/api/auth/social/${provider}/start?mode=link`;
  };

  const handleUnlink = async (provider: SocialProviderKey) => {
    setBusyProvider(provider);
    try {
      await unlinkProvider(provider);
      toast({
        title: "소셜 연동 해제 완료",
        description: `${SOCIAL_PROVIDER_LABELS[provider]} 계정 연결을 해제했어요.`,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "소셜 연동 해제에 실패했습니다.";
      toast({
        title: "소셜 연동 해제 실패",
        description: message,
      });
    } finally {
      setBusyProvider(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "grid max-h-[90vh] !w-[min(92vw,64rem)] !max-w-[64rem] grid-rows-[auto_minmax(0,1fr)] overflow-hidden p-0 focus:outline-none",
          modalSurfaceMutedClassName,
        )}
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <DialogHeader className="px-6 pb-4 pt-8 text-left sm:px-10 sm:pt-10">
          <div className="flex items-center gap-4">
            <div
              className={cn(
                "flex h-12 w-12 items-center justify-center rounded-2xl",
                modalAccentIconBadgeClassName,
              )}
            >
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <DialogTitle className="text-3xl font-bold text-white">
                계정 관리
              </DialogTitle>
              <DialogDescription className="mt-1.5 text-sm text-white/50">
                소셜 계정을 연동하여 더 안전하고 편리하게 로그인하세요.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="grid min-h-0 gap-5 overflow-y-auto px-6 pb-8 pt-4 [scrollbar-color:rgba(255,255,255,0.24)_transparent] [scrollbar-width:thin] sm:px-10 sm:pb-10 md:grid-cols-3 [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/20 [&::-webkit-scrollbar-track]:bg-transparent">
          {error ? (
            <div className="col-span-full flex items-center gap-3 rounded-2xl border border-rose-500/20 bg-rose-500/10 p-4 text-sm text-rose-200">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <p>{error}</p>
            </div>
          ) : null}

          {SOCIAL_PROVIDER_ORDER.map((provider) => {
            const status = resolveProviderStatus(
              profile?.socialAccounts,
              provider,
            );
            const linked = Boolean(status?.linked);
            const nickname = resolveNickname(status?.providerNickname);
            const meta = SOCIAL_PROVIDER_META[provider];
            const BrandIcon = meta.icon;
            const isBusy = busyProvider === provider;
            const cannotUnlinkLast = linked && linkedCount <= 1;

            return (
              <div
                key={provider}
                className={cn(
                  "group relative flex min-h-[18rem] flex-col overflow-hidden rounded-3xl border p-5 transition-all duration-300",
                  linked
                    ? cn(
                        meta.activeClasses,
                        "hover:-translate-y-1 hover:shadow-2xl",
                      )
                    : "border-white/10 bg-muted/25 hover:-translate-y-1 hover:bg-muted/45",
                )}
              >
                {/* Decorative background icon */}
                <BrandIcon className="absolute -right-6 -top-6 h-36 w-36 opacity-[0.025] transition-all duration-500 group-hover:scale-105 group-hover:opacity-[0.045]" />

                {/* Header: Icon & Status */}
                <div className="relative z-10 flex items-start justify-between">
                  <div
                    className={cn(
                      "flex h-14 w-14 items-center justify-center rounded-2xl transition-all duration-500",
                      linked
                        ? meta.iconContainerActive
                        : "border border-primary/14 bg-primary/[0.07] text-primary/45",
                    )}
                  >
                    <BrandIcon className="h-6 w-6" />
                  </div>

                  <div
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium backdrop-blur-md transition-colors",
                      linked
                        ? "border-white/10 bg-white/5 text-white/90"
                        : "border-white/5 bg-white/5 text-white/40",
                    )}
                  >
                    {loading ? (
                      <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                    ) : linked ? (
                      <CheckCircle2
                        className={cn("h-3.5 w-3.5", meta.textClass)}
                      />
                    ) : (
                      <CircleOff className="h-3.5 w-3.5" />
                    )}
                    {linked ? "연동됨" : "미연동"}
                  </div>
                </div>

                {/* Content: Nickname & Desc */}
                <div className="relative z-10 mt-auto flex flex-col pt-6">
                  <h3 className="text-xl font-semibold text-white/90">
                    {SOCIAL_PROVIDER_LABELS[provider]}
                  </h3>
                  <p className="mt-1 text-xs font-medium uppercase text-white/30">
                    Nickname
                  </p>
                  <p
                    className={cn(
                      "mt-1 truncate text-2xl font-bold",
                      linked ? "text-white" : "text-white/20",
                    )}
                  >
                    {loading
                      ? "-"
                      : linked
                        ? nickname || "닉네임 없음"
                        : "연동 필요"}
                  </p>
                  <p
                    className={cn(
                      "mt-3 text-sm leading-relaxed",
                      linked ? "text-white/60" : "text-white/30",
                    )}
                  >
                    {loading
                      ? "상태를 확인하는 중입니다..."
                      : linked
                        ? "현재 이 소셜 계정으로 로그인할 수 있습니다."
                        : "계정을 연결하여 간편하게 로그인하세요."}
                  </p>
                </div>

                {/* Action Button */}
                <button
                  type="button"
                  disabled={loading || isBusy || (linked && cannotUnlinkLast)}
                  onClick={() =>
                    linked ? void handleUnlink(provider) : handleLink(provider)
                  }
                  className={cn(
                    "group/btn relative z-10 mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-40",
                    linked
                      ? "border-white/10 bg-white/5 text-white/70 hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-400"
                      : cn(meta.buttonActive, "hover:shadow-lg"),
                  )}
                >
                  {isBusy ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  ) : linked ? (
                    <Unlink className="h-4 w-4 transition-transform group-hover/btn:scale-110 group-hover/btn:text-rose-400" />
                  ) : (
                    <Plus className="h-4 w-4 transition-transform group-hover/btn:scale-110 group-hover/btn:rotate-90" />
                  )}
                  {linked
                    ? cannotUnlinkLast
                      ? "최소 1개의 계정 필요"
                      : "연동 해제"
                    : "계정 연동하기"}
                </button>
              </div>
            );
          })}

          <div className="md:col-span-3">
            <OnboardingPreferencesSection
              open={open}
              hideError={Boolean(error)}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
