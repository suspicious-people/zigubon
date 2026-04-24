"use client";

import { useEffect, useState } from "react";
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
import {
  SOCIAL_LINK_INTENT_STORAGE_KEY,
  type SocialLinkIntent,
} from "@/features/auth/constants";

const INTEREST_OPTIONS = [
  "정치",
  "경제",
  "환경",
  "기후",
  "기술",
  "에너지",
  "보건",
  "문화",
];
const AGE_GROUP_OPTIONS = ["10대", "20대", "30대", "40대", "50대", "60대 이상"];
const JOB_OPTIONS = [
  "학생",
  "연구원",
  "개발자",
  "데이터 분석가",
  "기획자",
  "마케터",
  "공무원",
  "기타",
];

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

const inferAgeGroupFromAnswer = (answer: string) => {
  if (answer.includes("10대")) return "10대";
  if (answer.includes("20대")) return "20대";
  if (answer.includes("30대")) return "30대";
  if (answer.includes("40대")) return "40대";
  if (answer.includes("50대")) return "50대";
  if (answer.includes("60대")) return "60대 이상";
  if (answer.includes("대학생") || answer.includes("취준")) return "20대";
  return "30대";
};

const inferJobFromAnswer = (answer: string) => {
  if (answer.includes("학생")) return "학생";
  if (answer.includes("연구")) return "연구원";
  if (answer.includes("개발")) return "개발자";
  if (answer.includes("분석")) return "데이터 분석가";
  if (answer.includes("기획")) return "기획자";
  if (answer.includes("마케팅")) return "마케터";
  if (answer.includes("공무원")) return "공무원";
  return "기타";
};

const inferInterestsFromAnswer = (answer: string) => {
  const matched: string[] = [];

  if (answer.includes("정치") || answer.includes("외교")) matched.push("정치");
  if (
    answer.includes("경제") ||
    answer.includes("금융") ||
    answer.includes("물가")
  )
    matched.push("경제");
  if (answer.includes("환경")) matched.push("환경");
  if (answer.includes("기후") || answer.includes("탄소")) matched.push("기후");
  if (answer.includes("기술") || answer.includes("ai") || answer.includes("AI"))
    matched.push("기술");
  if (answer.includes("에너지") || answer.includes("원전"))
    matched.push("에너지");
  if (
    answer.includes("보건") ||
    answer.includes("의료") ||
    answer.includes("질병")
  )
    matched.push("보건");
  if (answer.includes("문화") || answer.includes("콘텐츠"))
    matched.push("문화");

  if (matched.length > 0) return [...new Set(matched)];
  return ["경제", "기후"];
};

type SignupModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type ApiResponse<T> = {
  success: boolean;
  data: T | null;
  error?: {
    code: string;
    message: string;
  } | null;
};

type SocialSignupCompleteResult = {
  userId: string;
  userRole: "USER" | "ADMIN";
  accessToken: string;
};

export function SignupModal({ open, onOpenChange }: SignupModalProps) {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const signupStep = useAuthStore((state) => state.signupStep);
  const signupProfile = useAuthStore((state) => state.signupProfile);
  const pendingSignupUserId = useAuthStore(
    (state) => state.pendingSignupUserId,
  );
  const pendingSignupProvider = useAuthStore(
    (state) => state.pendingSignupProvider,
  );
  const pendingSignupAccessToken = useAuthStore(
    (state) => state.pendingSignupAccessToken,
  );
  const linkedProvider = useAuthStore((state) => state.linkedProvider);
  const hasSignupLinkDecision = useAuthStore(
    (state) => state.hasSignupLinkDecision,
  );
  const onboardingMode = useAuthStore((state) => state.onboardingMode);
  const updateSignupProfile = useAuthStore(
    (state) => state.updateSignupProfile,
  );
  const chooseSignupLink = useAuthStore((state) => state.chooseSignupLink);
  const setOnboardingMode = useAuthStore((state) => state.setOnboardingMode);
  const nextSignupStep = useAuthStore((state) => state.nextSignupStep);
  const prevSignupStep = useAuthStore((state) => state.prevSignupStep);
  const openSignupStepModal = useUiStore((state) => state.openSignupStepModal);
  const closeModal = useUiStore((state) => state.closeModal);
  const [isCompleting, setIsCompleting] = useState(false);

  useEffect(() => {
    if (!open) return;
    openSignupStepModal(signupStep);
  }, [open, openSignupStepModal, signupStep]);

  const linkCandidates = getLinkCandidates(pendingSignupProvider);
  const shouldShowLinkSelection =
    signupStep === 1 && linkCandidates.length > 0 && !hasSignupLinkDecision;
  const shouldShowModeSelection =
    signupStep === 1 &&
    onboardingMode === null &&
    (hasSignupLinkDecision || linkCandidates.length === 0);

  const canMoveNext =
    (onboardingMode === "ai" &&
      signupStep === 1 &&
      signupProfile.aiAnswer.trim().length > 0) ||
    (onboardingMode === "guided" &&
      signupStep === 2 &&
      signupProfile.ageGroup.trim().length > 0 &&
      signupProfile.job.trim().length > 0);

  const canComplete =
    (onboardingMode === "ai" &&
      signupStep === 2 &&
      signupProfile.ageGroup.trim().length > 0 &&
      signupProfile.job.trim().length > 0 &&
      signupProfile.interests.length > 0) ||
    (onboardingMode === "guided" &&
      signupStep === 3 &&
      signupProfile.ageGroup.trim().length > 0 &&
      signupProfile.job.trim().length > 0 &&
      signupProfile.interests.length > 0);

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

  const handleComplete = async () => {
    if (!pendingSignupAccessToken) {
      toast({
        title: "회원가입 토큰이 없습니다.",
        description: "다시 소셜 로그인 후 시도해주세요.",
      });
      return;
    }

    setIsCompleting(true);
    try {
      const response = await fetch("/api/bff/auth/social/signup/complete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sourceAccessToken: pendingSignupAccessToken,
        }),
      });

      const payload = (await response.json()) as ApiResponse<SocialSignupCompleteResult>;
      if (!response.ok || !payload.success || !payload.data) {
        throw new Error(payload.error?.message ?? "회원가입 완료 처리에 실패했습니다.");
      }

      login({
        userId: payload.data.userId,
        userRole: payload.data.userRole,
        accessToken: payload.data.accessToken,
      });
      toast({
        title: "회원가입 완료",
        description: "환영합니다. 메인 화면으로 이동합니다.",
      });
      closeModal();
      router.push("/main");
    } catch (error) {
      toast({
        title: "회원가입 실패",
        description:
          error instanceof Error
            ? error.message
            : "회원가입 완료 처리에 실패했습니다.",
      });
    } finally {
      setIsCompleting(false);
    }
  };

  const handleLinkedAccountLogin = (provider: SocialProvider) => {
    if (
      !pendingSignupUserId ||
      !pendingSignupProvider ||
      !pendingSignupAccessToken
    ) {
      toast({
        title: "연동 준비 정보가 없습니다.",
        description: "다시 로그인 후 시도해주세요.",
      });
      return;
    }

    const linkIntent: SocialLinkIntent = {
      sourceUserId: pendingSignupUserId,
      sourceProvider: pendingSignupProvider,
      sourceAccessToken: pendingSignupAccessToken,
      targetProvider: provider,
    };
    window.sessionStorage.setItem(
      SOCIAL_LINK_INTENT_STORAGE_KEY,
      JSON.stringify(linkIntent),
    );
    window.location.href = `/api/bff/auth/social/${provider}/start`;
  };

  const handleStartAiMode = () => {
    setOnboardingMode("ai");
    openSignupStepModal(1);
  };

  const handleStartGuidedMode = () => {
    setOnboardingMode("guided");
    if (signupStep === 1) {
      nextSignupStep();
    }
    openSignupStepModal(2);
  };

  const handleResetModeSelection = () => {
    if (signupStep > 1) {
      prevSignupStep();
    }
    setOnboardingMode(null);
    openSignupStepModal(1);
  };

  const handleAiDraftGeneration = () => {
    const answer = signupProfile.aiAnswer.trim();
    if (!answer) return;
    updateSignupProfile({
      ageGroup: signupProfile.ageGroup || inferAgeGroupFromAnswer(answer),
      job: signupProfile.job || inferJobFromAnswer(answer),
      interests:
        signupProfile.interests.length > 0
          ? signupProfile.interests
          : inferInterestsFromAnswer(answer),
    });
    nextSignupStep();
    openSignupStepModal(2);
  };

  const handleNext = () => {
    if (onboardingMode === "ai" && signupStep === 1) {
      handleAiDraftGeneration();
      return;
    }
    if (onboardingMode === "guided" && signupStep === 2) {
      nextSignupStep();
      openSignupStepModal(3);
    }
  };

  const handlePrev = () => {
    if (onboardingMode === "ai" && signupStep === 2) {
      prevSignupStep();
      openSignupStepModal(1);
      return;
    }
    if (onboardingMode === "guided" && signupStep === 3) {
      prevSignupStep();
      openSignupStepModal(2);
      return;
    }
    if (onboardingMode === "guided" && signupStep === 2) {
      handleResetModeSelection();
    }
  };

  const description = shouldShowLinkSelection
    ? "기존 계정 연결 여부를 먼저 선택해주세요."
    : shouldShowModeSelection
      ? "AI 주관식 입력 또는 선택형 입력 중 원하는 온보딩 방식을 골라주세요."
      : onboardingMode === "ai" && signupStep === 1
        ? "1 / 2 단계: AI 질문에 자유롭게 답변해주세요."
        : onboardingMode === "ai" && signupStep === 2
          ? "2 / 2 단계: AI가 정리한 정보를 확인하고 수정해주세요."
          : onboardingMode === "guided" && signupStep === 2
            ? "1 / 2 단계: 나이대와 직업을 선택해주세요."
            : onboardingMode === "guided" && signupStep === 3
              ? "2 / 2 단계: 관심 주제를 1개 이상 선택해주세요."
              : "회원가입 정보를 입력해주세요.";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => event.preventDefault()}
        className="max-w-3xl border border-white/20 bg-[#0d1a2f]/95 p-0 text-white shadow-[0_28px_90px_rgba(2,8,22,0.72)] backdrop-blur-xl"
      >
        <DialogHeader className="px-8 pb-3 pt-8 text-left">
          <DialogTitle className="text-3xl font-semibold tracking-tight text-white">
            회원가입
          </DialogTitle>
          <DialogDescription className="text-base text-white/70">
            {description}
          </DialogDescription>
        </DialogHeader>

        <div className="px-8 pb-3 pt-3">
          {shouldShowLinkSelection ? (
            <div className="space-y-4 rounded-2xl border border-white/15 bg-white/5 p-5">
              <div className="space-y-1">
                <p className="text-base font-semibold text-white">
                  기존에 가입한 계정이 있나요?
                </p>
                <p className="text-sm text-white/70">
                  지금 선택한{" "}
                  {pendingSignupProvider
                    ? SOCIAL_PROVIDER_LABEL[pendingSignupProvider]
                    : "소셜"}{" "}
                  계정을 기존 계정과 연결할 수 있습니다.
                </p>
              </div>
              <div className="space-y-2">
                {linkCandidates.map((provider) => (
                  <button
                    key={provider}
                    type="button"
                    onClick={() => handleLinkedAccountLogin(provider)}
                    className="flex w-full items-center justify-between rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-left text-sm font-medium text-white transition hover:bg-white/20"
                  >
                    <span>
                      {SOCIAL_PROVIDER_LABEL[provider]} 계정과 연결하기
                    </span>
                    <span className="text-xs text-white/70">선택</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {shouldShowModeSelection ? (
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleStartAiMode}
                className="w-full rounded-2xl border border-cyan-300/40 bg-cyan-300/15 px-5 py-4 text-left transition hover:bg-cyan-300/25"
              >
                <p className="text-base font-semibold text-cyan-100">
                  AI 질문에 대답하기
                </p>
                <p className="mt-1 text-sm text-cyan-100/80">
                  자유롭게 입력하면 AI가 나이/직업/관심 주제를 구조화해서
                  보여줍니다.
                </p>
              </button>
              <button
                type="button"
                onClick={handleStartGuidedMode}
                className="w-full rounded-2xl border border-white/20 bg-white/10 px-5 py-4 text-left transition hover:bg-white/20"
              >
                <p className="text-base font-semibold text-white">
                  스킵하고 선택형 입력하기
                </p>
                <p className="mt-1 text-sm text-white/75">
                  나이대, 직업, 관심 주제를 단계별로 선택해서 빠르게 진행합니다.
                </p>
              </button>
            </div>
          ) : null}

          {!shouldShowLinkSelection &&
          onboardingMode === "ai" &&
          signupStep === 1 ? (
            <div className="space-y-3">
              <p className="text-sm font-medium text-white/80">
                예시: 30대 개발자이고, 기후 변화가 경제에 미치는 영향과 에너지
                이슈에 관심이 많아요.
              </p>
              <textarea
                value={signupProfile.aiAnswer}
                onChange={(event) =>
                  updateSignupProfile({ aiAnswer: event.target.value })
                }
                className="h-40 w-full resize-none rounded-xl border border-white/15 bg-white/5 p-4 text-sm text-white outline-none transition focus:border-white/40"
                placeholder="본인의 나이대, 직업, 관심 분야, 요즘 중요하게 보는 국제 이슈를 자유롭게 작성해주세요."
              />
            </div>
          ) : null}

          {!shouldShowLinkSelection &&
          onboardingMode === "ai" &&
          signupStep === 2 ? (
            <div className="space-y-5">
              <div className="space-y-2">
                <p className="text-sm font-medium text-white/80">
                  AI 추출 결과: 나이대
                </p>
                <div className="flex flex-wrap gap-2">
                  {AGE_GROUP_OPTIONS.map((ageGroup) => {
                    const selected = signupProfile.ageGroup === ageGroup;
                    return (
                      <button
                        key={ageGroup}
                        type="button"
                        onClick={() => updateSignupProfile({ ageGroup })}
                        className={`rounded-full border px-3 py-1.5 text-sm transition ${
                          selected
                            ? "border-cyan-300/70 bg-cyan-300/20 text-cyan-100"
                            : "border-white/20 bg-white/5 text-white/80 hover:bg-white/15"
                        }`}
                      >
                        {ageGroup}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium text-white/80">
                  AI 추출 결과: 직업
                </p>
                <input
                  value={signupProfile.job}
                  onChange={(event) =>
                    updateSignupProfile({ job: event.target.value })
                  }
                  className="h-12 w-full rounded-xl border border-white/15 bg-white/5 px-4 text-sm text-white outline-none transition focus:border-white/40"
                  placeholder="직업을 입력하거나 아래 추천값을 선택하세요."
                />
                <div className="flex flex-wrap gap-2">
                  {JOB_OPTIONS.map((job) => (
                    <button
                      key={job}
                      type="button"
                      onClick={() => updateSignupProfile({ job })}
                      className={`rounded-full border px-3 py-1.5 text-sm transition ${
                        signupProfile.job === job
                          ? "border-cyan-300/70 bg-cyan-300/20 text-cyan-100"
                          : "border-white/20 bg-white/5 text-white/80 hover:bg-white/15"
                      }`}
                    >
                      {job}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium text-white/80">
                  AI 추출 결과: 관심 주제
                </p>
                <div className="flex flex-wrap gap-2">
                  {INTEREST_OPTIONS.map((interest) => {
                    const selected = signupProfile.interests.includes(interest);
                    return (
                      <button
                        key={interest}
                        type="button"
                        onClick={() => handleToggleInterest(interest)}
                        className={`rounded-full border px-3 py-1.5 text-sm transition ${
                          selected
                            ? "border-cyan-300/70 bg-cyan-300/20 text-cyan-100"
                            : "border-white/20 bg-white/5 text-white/80 hover:bg-white/15"
                        }`}
                      >
                        {interest}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}

          {!shouldShowLinkSelection &&
          onboardingMode === "guided" &&
          signupStep === 2 ? (
            <div className="space-y-5">
              <div className="space-y-2">
                <p className="text-sm font-medium text-white/80">
                  나이대를 선택해주세요.
                </p>
                <div className="flex flex-wrap gap-2">
                  {AGE_GROUP_OPTIONS.map((ageGroup) => {
                    const selected = signupProfile.ageGroup === ageGroup;
                    return (
                      <button
                        key={ageGroup}
                        type="button"
                        onClick={() => updateSignupProfile({ ageGroup })}
                        className={`rounded-full border px-3 py-1.5 text-sm transition ${
                          selected
                            ? "border-cyan-300/70 bg-cyan-300/20 text-cyan-100"
                            : "border-white/20 bg-white/5 text-white/80 hover:bg-white/15"
                        }`}
                      >
                        {ageGroup}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium text-white/80">
                  직업을 선택해주세요.
                </p>
                <div className="flex flex-wrap gap-2">
                  {JOB_OPTIONS.map((job) => {
                    const selected = signupProfile.job === job;
                    return (
                      <button
                        key={job}
                        type="button"
                        onClick={() => updateSignupProfile({ job })}
                        className={`rounded-full border px-3 py-1.5 text-sm transition ${
                          selected
                            ? "border-cyan-300/70 bg-cyan-300/20 text-cyan-100"
                            : "border-white/20 bg-white/5 text-white/80 hover:bg-white/15"
                        }`}
                      >
                        {job}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}

          {!shouldShowLinkSelection &&
          onboardingMode === "guided" &&
          signupStep === 3 ? (
            <div className="space-y-3">
              <p className="text-sm font-medium text-white/80">
                관심 주제를 1개 이상 선택해주세요.
              </p>
              <div className="flex flex-wrap gap-2">
                {INTEREST_OPTIONS.map((interest) => {
                  const selected = signupProfile.interests.includes(interest);
                  return (
                    <button
                      key={interest}
                      type="button"
                      onClick={() => handleToggleInterest(interest)}
                      className={`rounded-full border px-3 py-1.5 text-sm transition ${
                        selected
                          ? "border-cyan-300/70 bg-cyan-300/20 text-cyan-100"
                          : "border-white/20 bg-white/5 text-white/80 hover:bg-white/15"
                      }`}
                    >
                      {interest}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {!shouldShowLinkSelection &&
          signupStep === 1 &&
          hasSignupLinkDecision &&
          linkedProvider ? (
            <div className="mt-4 rounded-xl border border-cyan-200/30 bg-cyan-300/10 px-4 py-3 text-sm text-cyan-100">
              {SOCIAL_PROVIDER_LABEL[linkedProvider]} 계정 연결을 선택했어요.
            </div>
          ) : null}
        </div>

        {shouldShowLinkSelection ? (
          <div className="flex items-center justify-end rounded-b-lg border-t border-white/10 bg-white/[0.04] px-8 py-4">
            <button
              type="button"
              onClick={() => chooseSignupLink(null)}
              className="rounded-full border border-white/20 bg-transparent px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
            >
              연결 없이 회원가입
            </button>
          </div>
        ) : shouldShowModeSelection ? (
          <div className="rounded-b-lg border-t border-white/10 bg-white/[0.04] px-8 py-4 text-right text-sm text-white/60">
            원하는 온보딩 방식을 선택하면 다음 화면으로 이동합니다.
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-b-lg border-t border-white/10 bg-white/[0.04] px-8 py-4">
            <button
              type="button"
              onClick={
                onboardingMode === "ai" && signupStep === 1
                  ? handleResetModeSelection
                  : handlePrev
              }
              className="rounded-full border border-white/20 bg-transparent px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
            >
              {onboardingMode === "ai" && signupStep === 1
                ? "방식 다시 선택"
                : "이전"}
            </button>

            {(onboardingMode === "ai" && signupStep === 2) ||
            (onboardingMode === "guided" && signupStep === 3) ? (
              <button
                type="button"
                onClick={handleComplete}
                disabled={!canComplete || isCompleting}
                className="rounded-full border border-white/20 bg-cyan-400/20 px-5 py-2 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-400/30 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isCompleting ? "저장 중..." : "저장 후 메인으로"}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleNext}
                disabled={!canMoveNext}
                className="rounded-full border border-white/20 bg-white/10 px-5 py-2 text-sm font-semibold text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {onboardingMode === "ai" && signupStep === 1
                  ? "AI 결과 확인"
                  : "다음"}
              </button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
