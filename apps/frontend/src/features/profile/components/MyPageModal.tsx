"use client";

import {
  AlertCircle,
  CheckCircle2,
  CircleOff,
  Chrome,
  Compass,
  LoaderCircle,
  MessageCircle,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Unlink,
  UserRoundCog,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay/dialog";
import { cn } from "@/lib/utils";
import {
  useOnboardingSettings,
  useProfileSummary,
} from "@/features/profile/hooks";
import { toast } from "@/hooks/use-toast";
import { API_BASE_URL } from "@/lib/constants";
import { PersonaProfilePanel } from "@/features/profile/components/PersonaProfileModal";
import { OnboardingPreferencesSection } from "@/features/profile/components/OnboardingPreferencesSection";
import { useUiStore } from "@/store/ui-store";
import type {
  SocialAccountStatus,
  SocialProviderKey,
} from "@/features/profile/types";
import {
  modalAccentIconBadgeClassName,
  modalSurfaceMutedClassName,
} from "@/components/ui/overlay/modal-styles";
import { useAuthStore } from "@/store/auth-store";

type MyPageModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  view?: "account" | "profile";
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
const accountModalSurfaceClassName =
  "rounded-[1.65rem] border border-cyan-100/52 bg-[#25313b]/86 text-white shadow-[0_28px_90px_rgba(2,8,23,0.46),0_0_42px_rgba(103,232,249,0.12)] ring-1 ring-white/12 backdrop-blur-xl";
const accountModalPanelClassName =
  "rounded-[1.35rem] border border-cyan-100/24 bg-slate-700/34 text-white shadow-[0_18px_44px_rgba(2,8,23,0.22)] ring-1 ring-white/8 backdrop-blur-sm";
const accountModalInteractivePanelClassName =
  "rounded-[1.35rem] border border-cyan-100/20 bg-slate-700/30 text-white shadow-[0_16px_38px_rgba(2,8,23,0.18)] ring-1 ring-white/7 backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:border-cyan-100/48 hover:bg-cyan-100/[0.075] hover:shadow-[0_20px_46px_rgba(8,145,178,0.13)]";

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

export function MyPageModal({
  open,
  onOpenChange,
  view = "profile",
}: MyPageModalProps) {
  const isLoggedIn = useAuthStore((state) => state.isLoggedIn);
  const { profile, loading, error, unlinkProvider } = useProfileSummary(
    open && isLoggedIn,
  );
  const { settings, loading: onboardingLoading } = useOnboardingSettings(
    open && isLoggedIn && view === "profile",
  );
  const openOnboardingModal = useUiStore((state) => state.openOnboardingModal);
  const openLoginModal = useUiStore((state) => state.openLoginModal);
  const [busyProvider, setBusyProvider] = useState<SocialProviderKey | null>(
    null,
  );
  const linkedCount =
    profile?.socialAccounts.filter((account) => account.linked).length ?? 0;
  const displayNickname =
    profile?.socialAccounts
      .map((account) => resolveNickname(account.providerNickname))
      .find(Boolean) ?? "사용자";
  const primaryInterest = settings?.interestTopics[0]?.label?.trim() || null;
  const introText = primaryInterest
    ? `${primaryInterest}에 관심 있는 ${displayNickname}님`
    : "관심사를 설정 중인 사용자님";
  const isAccountView = view === "account";
  const HeaderIcon = isAccountView ? ShieldCheck : UserRoundCog;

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

  const handleOpenInitialOnboarding = () => {
    onOpenChange(false);
    window.setTimeout(() => openOnboardingModal(), 0);
  };

  const handleOpenProfileCreate = () => {
    onOpenChange(false);
    window.setTimeout(() => openOnboardingModal("profile-create"), 0);
  };

  useEffect(() => {
    if (!open || isLoggedIn) {
      return;
    }

    onOpenChange(false);
    openLoginModal();
  }, [isLoggedIn, onOpenChange, open, openLoginModal]);

  if (open && !isLoggedIn) {
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "grid max-h-[90vh] !w-[min(92vw,64rem)] !max-w-[64rem] grid-rows-[auto_minmax(0,1fr)] overflow-hidden p-0 focus:outline-none",
          isAccountView
            ? accountModalSurfaceClassName
            : modalSurfaceMutedClassName,
        )}
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <DialogHeader
          className={cn(
            "px-6 pb-4 pt-8 text-left sm:px-10 sm:pt-10",
            isAccountView && "border-b border-cyan-100/22 bg-slate-700/36",
          )}
          style={
            isAccountView
              ? {
                  backgroundImage:
                    "linear-gradient(180deg, rgba(71,85,105,0.46), rgba(30,41,59,0.28))",
                }
              : undefined
          }
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <div
                className={cn(
                  "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl",
                  isAccountView
                    ? "border border-cyan-100/28 bg-cyan-100/9 text-cyan-50/76 shadow-[0_0_18px_rgba(103,232,249,0.12)]"
                    : modalAccentIconBadgeClassName,
                )}
              >
                <HeaderIcon className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-3xl font-bold text-white">
                  {isAccountView ? "계정 연동 현황" : "프로필 설정"}
                </DialogTitle>
                <DialogDescription className="mt-1.5 text-sm text-white/50">
                  {isAccountView
                    ? "로그인과 계정 복구에 사용할 소셜 계정을 관리합니다."
                    : onboardingLoading
                      ? "관심사를 확인하는 중입니다."
                      : introText}
                </DialogDescription>
              </div>
            </div>
          </div>
        </DialogHeader>

        <div
          className={cn(
            "min-h-0 space-y-6 overflow-y-auto px-6 pb-8 pt-4 [scrollbar-color:rgba(255,255,255,0.24)_transparent] [scrollbar-width:thin] sm:px-10 sm:pb-10 [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/20 [&::-webkit-scrollbar-track]:bg-transparent",
            isAccountView && "bg-slate-800/26",
          )}
          style={
            isAccountView
              ? {
                  backgroundImage:
                    "radial-gradient(circle at 12% 0%, rgba(125,211,252,0.16), transparent 34%), linear-gradient(180deg, rgba(15,23,42,0.16), rgba(15,23,42,0.38))",
                }
              : undefined
          }
        >
          {error ? (
            <div className="flex items-center gap-3 rounded-2xl border border-rose-500/20 bg-rose-500/10 p-4 text-sm text-rose-200">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <p>{error}</p>
            </div>
          ) : null}

          {isAccountView ? (
            <section
              className={cn(accountModalPanelClassName, "space-y-4 p-5")}
            >
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h3 className="text-xl font-bold text-white">연동 현황</h3>
                  <p className="mt-1 text-sm text-white/45">
                    로그인과 계정 복구에 사용할 소셜 계정입니다.
                  </p>
                </div>
                <ShieldCheck className="h-5 w-5 text-primary/70" />
              </div>

              <div className="grid gap-3 md:grid-cols-3">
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
                        "group relative flex min-h-[13rem] flex-col overflow-hidden p-5",
                        linked
                          ? cn(
                              accountModalInteractivePanelClassName,
                              "border-cyan-100/28 bg-cyan-100/[0.085]",
                            )
                          : accountModalInteractivePanelClassName,
                      )}
                    >
                      <BrandIcon className="absolute -right-6 -top-6 h-32 w-32 opacity-[0.025] transition-all duration-500 group-hover:scale-105 group-hover:opacity-[0.045]" />

                      <div className="relative z-10 flex items-start justify-between">
                        <div
                          className={cn(
                            "flex h-12 w-12 items-center justify-center rounded-2xl transition-all duration-500",
                            linked
                              ? meta.iconContainerActive
                              : "border border-primary/14 bg-primary/[0.07] text-primary/45",
                          )}
                        >
                          <BrandIcon className="h-5 w-5" />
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

                      <div className="relative z-10 mt-auto flex flex-col pt-4">
                        <h4 className="text-lg font-semibold text-white/90">
                          {SOCIAL_PROVIDER_LABELS[provider]}
                        </h4>
                        <p
                          className={cn(
                            "mt-1 truncate text-xl font-bold",
                            linked ? "text-white" : "text-white/20",
                          )}
                        >
                          {loading
                            ? "-"
                            : linked
                              ? nickname || "닉네임 없음"
                              : "연동 필요"}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={
                          loading || isBusy || (linked && cannotUnlinkLast)
                        }
                        onClick={() =>
                          linked
                            ? void handleUnlink(provider)
                            : handleLink(provider)
                        }
                        className={cn(
                          "group/btn relative z-10 mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-40",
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
              </div>
            </section>
          ) : (
            <>
              <section className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-bold text-white">
                      프로필 관리
                    </h3>
                    <p className="mt-1 text-sm text-white/45">
                      개인 프로필과 기업 프로필을 한 곳에서 관리합니다.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenProfileCreate}
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-primary/32 bg-primary/12 px-4 text-sm font-bold text-primary transition hover:border-primary/48 hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45"
                  >
                    <Plus className="h-4 w-4" />
                    프로필 추가
                  </button>
                </div>
                <PersonaProfilePanel
                  open={open}
                  defaultPersonName={displayNickname}
                />
              </section>

              <section className="space-y-3">
                <div>
                  <h3 className="text-xl font-bold text-white">온보딩 관리</h3>
                  <p className="mt-1 text-sm text-white/45">
                    처음 설정한 기준과 고급 개인화 기준을 조정합니다.
                  </p>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <button
                    type="button"
                    onClick={handleOpenInitialOnboarding}
                    className="flex items-center gap-4 rounded-3xl border border-white/10 bg-white/[0.045] px-5 py-4 text-left transition hover:border-primary/28 hover:bg-primary/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45"
                  >
                    <span
                      className={cn(
                        "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-primary/85",
                        modalAccentIconBadgeClassName,
                      )}
                    >
                      <Compass className="h-5 w-5" />
                    </span>
                    <span>
                      <span className="block text-base font-bold text-white">
                        초기 온보딩 관리
                      </span>
                      <span className="mt-1 block text-sm text-white/45">
                        기본 관점과 관심사를 다시 설정합니다.
                      </span>
                    </span>
                  </button>
                  <div className="flex items-center gap-4 rounded-3xl border border-white/10 bg-white/[0.045] px-5 py-4">
                    <span
                      className={cn(
                        "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-primary/85",
                        modalAccentIconBadgeClassName,
                      )}
                    >
                      <Sparkles className="h-5 w-5" />
                    </span>
                    <span>
                      <span className="block text-base font-bold text-white">
                        고급 온보딩 관리
                      </span>
                      <span className="mt-1 block text-sm text-white/45">
                        아래 세부 항목에서 바로 조정합니다.
                      </span>
                    </span>
                  </div>
                </div>
                <OnboardingPreferencesSection
                  open={open}
                  hideError={Boolean(error)}
                />
              </section>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
