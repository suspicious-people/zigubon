"use client";

import { useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth-store";
import { useUiStore } from "@/store/ui-store";

const INTEREST_OPTIONS = ["정치", "경제", "환경", "기후", "기술", "에너지", "보건", "문화"];

type SignupModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function SignupModal({ open, onOpenChange }: SignupModalProps) {
  const router = useRouter();
  const signupStep = useAuthStore((state) => state.signupStep);
  const signupProfile = useAuthStore((state) => state.signupProfile);
  const updateSignupProfile = useAuthStore((state) => state.updateSignupProfile);
  const nextSignupStep = useAuthStore((state) => state.nextSignupStep);
  const prevSignupStep = useAuthStore((state) => state.prevSignupStep);
  const completeSignup = useAuthStore((state) => state.completeSignup);
  const openSignupStepModal = useUiStore((state) => state.openSignupStepModal);
  const closeModal = useUiStore((state) => state.closeModal);

  useEffect(() => {
    if (!open) return;
    openSignupStepModal(signupStep);
  }, [open, openSignupStepModal, signupStep]);

  const canMoveNext =
    (signupStep === 1 && signupProfile.aiAnswer.trim().length > 0) ||
    (signupStep === 2 && signupProfile.job.trim().length > 0) ||
    (signupStep === 3 && signupProfile.interests.length > 0);

  const handleToggleInterest = (interest: string) => {
    const isSelected = signupProfile.interests.includes(interest);
    if (isSelected) {
      updateSignupProfile({
        interests: signupProfile.interests.filter((item) => item !== interest),
      });
      return;
    }

    updateSignupProfile({
      interests: [...signupProfile.interests, interest],
    });
  };

  const handleComplete = () => {
    completeSignup();
    closeModal();
    router.push("/main");
  };

  const handleNext = () => {
    if (signupStep >= 3) return;
    nextSignupStep();
    openSignupStepModal((signupStep + 1) as 2 | 3);
  };

  const handlePrev = () => {
    if (signupStep <= 1) return;
    prevSignupStep();
    openSignupStepModal((signupStep - 1) as 1 | 2);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl border border-white/20 bg-[#0d1a2f]/95 p-0 text-white shadow-[0_28px_90px_rgba(2,8,22,0.72)] backdrop-blur-xl">
        <DialogHeader className="px-8 pb-3 pt-8 text-left">
          <DialogTitle className="text-3xl font-semibold tracking-tight text-white">회원가입</DialogTitle>
          <DialogDescription className="text-base text-white/70">
            {signupStep} / 3 단계 입력으로 개인화 추천을 시작합니다.
          </DialogDescription>
        </DialogHeader>

        <div className="px-8 pb-3 pt-3">
          {signupStep === 1 ? (
            <div className="space-y-3">
              <p className="text-sm font-medium text-white/80">AI 질문: 어떤 글로벌 이슈를 가장 우선적으로 보고 싶나요?</p>
              <textarea
                value={signupProfile.aiAnswer}
                onChange={(event) => updateSignupProfile({ aiAnswer: event.target.value })}
                className="h-36 w-full resize-none rounded-xl border border-white/15 bg-white/5 p-4 text-sm text-white outline-none transition focus:border-white/40"
                placeholder="예: 기후 변화가 각 나라 경제에 주는 영향을 중점적으로 보고 싶어요."
              />
            </div>
          ) : null}

          {signupStep === 2 ? (
            <div className="space-y-3">
              <p className="text-sm font-medium text-white/80">직업을 알려주세요.</p>
              <input
                value={signupProfile.job}
                onChange={(event) => updateSignupProfile({ job: event.target.value })}
                className="h-12 w-full rounded-xl border border-white/15 bg-white/5 px-4 text-sm text-white outline-none transition focus:border-white/40"
                placeholder="예: 데이터 분석가"
              />
            </div>
          ) : null}

          {signupStep === 3 ? (
            <div className="space-y-3">
              <p className="text-sm font-medium text-white/80">관심사를 1개 이상 선택해주세요.</p>
              <div className="flex flex-wrap gap-2">
                {INTEREST_OPTIONS.map((interest) => {
                  const selected = signupProfile.interests.includes(interest);
                  return (
                    <button
                      key={interest}
                      type="button"
                      onClick={() => handleToggleInterest(interest)}
                      className={`rounded-full border px-3 py-1.5 text-sm transition ${
                        selected ? "border-cyan-300/70 bg-cyan-300/20 text-cyan-100" : "border-white/20 bg-white/5 text-white/80 hover:bg-white/15"
                      }`}
                    >
                      {interest}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-between rounded-b-lg border-t border-white/10 bg-white/[0.04] px-8 py-4">
          <button
            type="button"
            onClick={handlePrev}
            disabled={signupStep === 1}
            className="rounded-full border border-white/20 bg-transparent px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            이전
          </button>
          {signupStep < 3 ? (
            <button
              type="button"
              onClick={handleNext}
              disabled={!canMoveNext}
              className="rounded-full border border-white/20 bg-white/10 px-5 py-2 text-sm font-semibold text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              다음
            </button>
          ) : (
            <button
              type="button"
              onClick={handleComplete}
              disabled={!canMoveNext}
              className="rounded-full border border-white/20 bg-cyan-400/20 px-5 py-2 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-400/30 disabled:cursor-not-allowed disabled:opacity-40"
            >
              완료 후 메인으로
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
