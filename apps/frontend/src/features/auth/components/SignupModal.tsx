"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay/dialog";
import { useRouter } from "next/navigation";
import { useAuthStore, type SocialProvider } from "@/store/auth-store";
import { useUiStore } from "@/store/ui-store";
import { toast } from "@/hooks/use-toast";
import { API_BASE_URL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import {
  SOCIAL_LINK_INTENT_STORAGE_KEY,
  type SocialLinkIntent,
} from "@/features/auth/constants";
import {
  modalInteractivePanelClassName,
  modalPrimaryPillButtonClassName,
  modalSecondaryPillButtonClassName,
} from "@/components/ui/overlay/modal-styles";

const SOCIAL_PROVIDER_LABEL: Record<SocialProvider, string> = {
  google: "구글",
  kakao: "카카오",
  naver: "네이버",
};

const getLinkCandidates = (
  provider: SocialProvider | null,
): SocialProvider[] => {
  if (!provider) return [];
  return (["google", "kakao", "naver"] as SocialProvider[]).filter(
    (candidate) => candidate !== provider,
  );
};

type SignupModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function SignupModal({ open, onOpenChange }: SignupModalProps) {
  const router = useRouter();
  const pendingSignupUserId = useAuthStore(
    (state) => state.pendingSignupUserId,
  );
  const pendingSignupProvider = useAuthStore(
    (state) => state.pendingSignupProvider,
  );
  const chooseSignupLink = useAuthStore((state) => state.chooseSignupLink);
  const resetSignup = useAuthStore((state) => state.resetSignup);
  const closeModal = useUiStore((state) => state.closeModal);
  const openOnboardingModal = useUiStore((state) => state.openOnboardingModal);

  const linkCandidates = getLinkCandidates(pendingSignupProvider);

  const handleLinkedAccountLogin = (provider: SocialProvider) => {
    if (!pendingSignupUserId || !pendingSignupProvider) {
      toast({
        title: "연동 준비 정보가 없습니다.",
        description: "다시 로그인 후 시도해주세요.",
      });
      return;
    }

    const linkIntent: SocialLinkIntent = {
      sourceUserId: pendingSignupUserId,
      sourceProvider: pendingSignupProvider,
      targetProvider: provider,
    };
    window.sessionStorage.setItem(
      SOCIAL_LINK_INTENT_STORAGE_KEY,
      JSON.stringify(linkIntent),
    );
    window.location.href = `${API_BASE_URL}/api/auth/social/${provider}/start`;
  };

  const handleContinueWithoutLink = () => {
    chooseSignupLink(null);
    closeModal();
    if (window.location.pathname === "/main") {
      openOnboardingModal();
      return;
    }

    router.push("/main?onboarding=1");
  };

  const handleCancelSignup = () => {
    resetSignup();
    closeModal();
    if (window.location.pathname === "/main") {
      openOnboardingModal();
      return;
    }

    router.push("/main?onboarding=1");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => event.preventDefault()}
        showCloseButton={false}
        overlayClassName="bg-slate-950/38"
        className="w-[min(92vw,45rem)] max-w-none gap-6 rounded-[18px] border border-cyan-50/54 bg-cyan-50/[0.105] p-7 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_0_34px_rgba(186,230,253,0.2),0_0_82px_rgba(56,189,248,0.13)] backdrop-blur-xl sm:max-w-none sm:p-8"
      >
        <DialogHeader>
          <DialogTitle className="text-3xl font-black tracking-normal text-white">
            기존에 가입한 계정이 있나요?
          </DialogTitle>
          <DialogDescription className="text-base leading-relaxed text-cyan-50/64">
            기존 계정이 있다면 연결하고, 없다면 온보딩 페이지에서 가입을
            마무리합니다.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {linkCandidates.map((provider) => (
            <button
              key={provider}
              type="button"
              onClick={() => handleLinkedAccountLogin(provider)}
              className={cn(
                modalInteractivePanelClassName,
                "flex min-h-16 w-full items-center justify-between rounded-2xl border-cyan-100/28 bg-slate-950/36 px-5 py-4 text-left text-base font-black text-cyan-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition hover:border-cyan-100/64 hover:bg-cyan-100/[0.11] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-100/50",
              )}
            >
              <span>{SOCIAL_PROVIDER_LABEL[provider]} 계정과 연결하기</span>
              <span className="text-xs font-bold text-cyan-50/62">선택</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
          <button
            type="button"
            onClick={handleCancelSignup}
            className={cn(
              modalSecondaryPillButtonClassName,
              "min-h-11 px-5 py-2 text-sm font-bold text-cyan-50/72 hover:text-white",
            )}
          >
            회원가입 취소
          </button>
          <button
            type="button"
            onClick={handleContinueWithoutLink}
            className={cn(
              modalPrimaryPillButtonClassName,
              "min-h-11 border-cyan-50/62 bg-cyan-100/[0.16] px-5 py-2 text-sm font-black text-cyan-50 shadow-[0_0_22px_rgba(186,230,253,0.18)] hover:bg-cyan-100/[0.24]",
            )}
          >
            연결 없이 회원가입
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
