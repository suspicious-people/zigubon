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
import { surfaceSize } from "@/lib/surface-size";
import {
  SOCIAL_LINK_INTENT_STORAGE_KEY,
  type SocialLinkIntent,
} from "@/features/auth/constants";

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

  const handleExit = () => {
    resetSignup();
    closeModal();
    router.push("/main");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => event.preventDefault()}
        showCloseButton={false}
        overlayClassName="bg-black/30 backdrop-blur-[2px]"
        className={`${surfaceSize.modalMd} rounded-[28px] border border-cyan-100/28 bg-[#020711]/96 p-7 text-white shadow-[0_30px_100px_rgba(2,12,27,0.85)]`}
      >
        <DialogHeader>
          <DialogTitle className="text-2xl text-cyan-50">
            기존에 가입한 계정이 있나요?
          </DialogTitle>
          <DialogDescription className="text-white/62">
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
              className="flex w-full items-center justify-between rounded-2xl border border-cyan-100/22 bg-white/[0.06] px-5 py-4 text-left text-sm font-bold text-cyan-50 transition hover:border-cyan-100/50 hover:bg-cyan-100/12"
            >
              <span>{SOCIAL_PROVIDER_LABEL[provider]} 계정과 연결하기</span>
              <span className="text-xs text-cyan-100/65">선택</span>
            </button>
          ))}
        </div>

        <div className="flex justify-end gap-2 pt-3">
          <button
            type="button"
            onClick={handleExit}
            className="rounded-full border border-white/18 bg-white/[0.05] px-5 py-2 text-sm font-semibold text-white/70 transition hover:bg-white/12 hover:text-white"
          >
            나가기
          </button>
          <button
            type="button"
            onClick={handleContinueWithoutLink}
            className="rounded-full border border-cyan-100/40 bg-cyan-200/18 px-5 py-2 text-sm font-bold text-cyan-50 transition hover:bg-cyan-200/25"
          >
            연결 없이 회원가입
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
