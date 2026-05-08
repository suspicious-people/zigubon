"use client";

import {
  BriefcaseBusiness,
  Check,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Radar,
  Sparkles,
  WalletCards,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/overlay/alert-dialog";
import type {
  ExplanationLevel,
  SignupProfile,
} from "@/store/auth-store";
import { cn } from "@/lib/utils";
import {
  ASSET_GROUPS,
  CAREER_STATUS_OPTIONS,
  EXPLANATION_LEVEL_OPTIONS,
  INDUSTRY_GROUPS,
  INTEREST_GROUPS,
  ROLE_OPTIONS,
  type OnboardingGroup,
  type OnboardingOption,
} from "@/features/onboarding/onboarding-options";

type OnboardingSurveyProps = {
  profile: SignupProfile;
  step: OnboardingStep;
  isCompleting: boolean;
  linkedProviderLabel?: string | null;
  variant?: "modal" | "hud";
  canMoveNext: boolean;
  canComplete: boolean;
  onUpdateProfile: (payload: Partial<SignupProfile>) => void;
  onPrev: () => void;
  onNext: () => void;
  onComplete: () => void;
  onExit?: () => void;
};

export type OnboardingStep = 1 | 2 | 3 | 4;

const SURVEY_STEPS = [
  { step: 1 as const, label: "관심 신호", icon: Sparkles },
  { step: 2 as const, label: "기본 프로필", icon: BriefcaseBusiness },
  { step: 3 as const, label: "산업 관심사", icon: Radar },
  { step: 4 as const, label: "자산 레이더", icon: WalletCards },
];

const toggleValue = (values: string[], value: string) =>
  values.includes(value)
    ? values.filter((item) => item !== value)
    : [...values, value];

function OptionChip({
  option,
  selected,
  onClick,
  size = "md",
}: {
  option: OnboardingOption;
  selected: boolean;
  onClick: () => void;
  size?: "sm" | "md";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex min-h-10 items-center justify-center rounded-full border bg-transparent text-left font-semibold transition",
        selected
          ? "border-cyan-100/78 text-white shadow-[0_0_18px_rgba(103,232,249,0.14)] focus:outline-none focus:ring-2 focus:ring-cyan-200/45"
          : "border-white/14 text-white/48 shadow-none hover:border-white/24 hover:text-white/68 focus:outline-none focus:ring-0",
        size === "sm" ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm",
      )}
    >
      <span className="break-keep leading-snug">{option.label}</span>
    </button>
  );
}

function OptionGroup({
  group,
  selectedCodes,
  onToggle,
  includeParent,
}: {
  group: OnboardingGroup;
  selectedCodes: string[];
  onToggle: (code: string) => void;
  includeParent?: boolean;
}) {
  const parentSelected = selectedCodes.includes(group.code);

  return (
    <section className="rounded-2xl border border-cyan-100/14 bg-black/24 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-cyan-50">{group.title}</h3>
        {includeParent ? (
          <button
            type="button"
            onClick={() => onToggle(group.code)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-semibold transition",
              parentSelected
                ? "border-cyan-100/78 bg-transparent text-white"
                : "border-white/18 bg-transparent text-white/56 hover:border-white/36 hover:text-white/82",
            )}
          >
            보유
          </button>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {group.options.map((option) => (
          <OptionChip
            key={option.code}
            option={option}
            selected={selectedCodes.includes(option.code)}
            onClick={() => onToggle(option.code)}
            size="sm"
          />
        ))}
      </div>
    </section>
  );
}

export function OnboardingSurvey({
  profile,
  step,
  isCompleting,
  linkedProviderLabel,
  variant = "modal",
  canMoveNext,
  canComplete,
  onUpdateProfile,
  onPrev,
  onNext,
  onComplete,
  onExit,
}: OnboardingSurveyProps) {
  const setCareerStatus = (code: string) => {
    onUpdateProfile({
      careerStatus: code,
      job:
        CAREER_STATUS_OPTIONS.find((option) => option.code === code)?.label ??
        "",
    });
  };

  const setExplanationLevel = (code: string) => {
    onUpdateProfile({
      explanationLevel: code as ExplanationLevel,
    });
  };

  const toggleInterestTopic = (code: string) => {
    onUpdateProfile({
      interestTopicCodes: toggleValue(profile.interestTopicCodes, code),
    });
  };

  const toggleRoleCategory = (code: string) => {
    onUpdateProfile({
      roleCategoryCodes: toggleValue(profile.roleCategoryCodes, code),
    });
  };

  const toggleIndustryCategory = (code: string) => {
    onUpdateProfile({
      industryCategoryCodes: toggleValue(profile.industryCategoryCodes, code),
    });
  };

  const toggleAssetTopic = (code: string) => {
    onUpdateProfile({
      assetTopicCodes: toggleValue(profile.assetTopicCodes, code),
    });
  };
  const isHud = variant === "hud";

  return (
    <div
      className={cn(
        "flex w-full flex-col items-start",
        isHud ? "max-w-[520px] gap-3" : "max-w-5xl gap-4",
      )}
    >
      {onExit ? (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button
              type="button"
              aria-label="온보딩 뒤로가기"
              className={cn(
                "ml-1 inline-flex min-h-10 items-center gap-2 rounded-full border border-cyan-100/24 bg-slate-950/46 px-4 text-xs font-semibold text-white/78 shadow-[0_12px_32px_rgba(2,8,23,0.28)] backdrop-blur-md transition-colors hover:border-cyan-100/48 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200/40 sm:text-sm",
                isHud ? "self-start" : "sm:ml-2",
              )}
            >
              <ArrowLeft className="size-4 shrink-0" />
              뒤로가기
            </button>
          </AlertDialogTrigger>
          <AlertDialogContent className="border border-cyan-100/24 bg-[#071221]/96 text-white shadow-[0_28px_90px_rgba(2,8,23,0.72)] backdrop-blur-xl">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-white">
                온보딩을 나갈까요?
              </AlertDialogTitle>
              <AlertDialogDescription className="text-white/66">
                뒤로 가기를 누를 시에 지금까지 저장된 내용이 모두 사라질 수도
                있습니다.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="border-white/16 bg-white/6 text-white hover:bg-white/12 hover:text-white">
                계속 작성
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={onExit}
                className="border-cyan-100/32 bg-cyan-300/18 text-cyan-50 hover:bg-cyan-300/26"
              >
                뒤로가기
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}

      <div
        className={cn(
          "relative w-full overflow-hidden border text-white",
          isHud
            ? "rounded-[18px] border-cyan-100/58 bg-cyan-50/[0.095] shadow-[inset_0_0_32px_rgba(224,242,254,0.18),0_0_42px_rgba(186,230,253,0.36)] backdrop-blur-[12px]"
            : "rounded-[28px] border-cyan-100/28 bg-[#020711]/96 shadow-[0_30px_100px_rgba(2,12,27,0.85)]",
        )}
      >
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-90"
        style={{
          backgroundImage:
            "linear-gradient(180deg, rgba(224,242,254,0.12), transparent 18%, rgba(8,47,73,0.12) 100%), linear-gradient(90deg, transparent, rgba(125,211,252,0.12) 50%, transparent), repeating-linear-gradient(180deg, rgba(255,255,255,0.035) 0 1px, transparent 1px 8px)",
          backgroundSize: "auto, auto, auto",
        }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-6 top-10 h-px bg-cyan-100/34 shadow-[0_0_16px_rgba(186,230,253,0.32)]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-6 bottom-5 h-px bg-cyan-100/26 shadow-[0_0_14px_rgba(186,230,253,0.24)]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-7 top-4 h-16 border-x border-t border-cyan-100/38 shadow-[0_0_28px_rgba(125,211,252,0.18)]"
        style={{
          clipPath:
            "polygon(0 0, 100% 0, 95% 100%, 65% 100%, 60% 58%, 40% 58%, 35% 100%, 5% 100%)",
        }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-5 bottom-4 h-14 border-x border-b border-cyan-100/30"
        style={{
          clipPath:
            "polygon(4% 0, 35% 0, 39% 42%, 61% 42%, 65% 0, 96% 0, 100% 100%, 0 100%)",
        }}
      />

      <div
        className={cn(
          "relative z-10 grid grid-rows-[auto_auto_1fr_auto] px-6 pb-6 pt-7 sm:px-8 lg:px-10",
          isHud
            ? "h-[68vh] min-h-[430px] max-h-[680px] px-5 pb-5 pt-4 sm:px-6"
            : "h-[90vh] min-h-[620px]",
        )}
      >
        <header className="mx-auto flex w-full max-w-4xl flex-col items-center gap-3 text-center">
          <p
            className={cn(
              "font-semibold tracking-tight text-cyan-50",
              isHud ? "text-sm sm:text-base" : "text-2xl sm:text-3xl",
            )}
          >
            {isHud
              ? "Onboarding Survey: Tell us about your journey"
              : "Welcome to ZiguBon"}
          </p>
          {!isHud ? (
            <div className="flex items-center gap-2 rounded-full border border-cyan-100/24 bg-white/[0.055] px-4 py-1.5 text-xs font-semibold text-cyan-50/80">
              <Radar className="size-3.5" />
              <span>Onboarding Survey</span>
            </div>
          ) : null}
          {linkedProviderLabel && !isHud ? (
            <p className="text-xs font-medium text-cyan-100/66">
              {linkedProviderLabel} 계정 연결이 선택되었습니다.
            </p>
          ) : null}
        </header>

        <nav
          className={cn(
            "mx-auto grid w-full max-w-3xl grid-cols-4 gap-2",
            isHud ? "mt-3" : "mt-6",
          )}
        >
          {SURVEY_STEPS.map(({ step: itemStep, label, icon: Icon }) => {
            const active = step === itemStep;
            const completed = step > itemStep;
            return (
              <div
                key={itemStep}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-full border px-2 text-xs font-bold transition",
                  isHud ? "min-h-8" : "min-h-11",
                  active
                    ? "border-cyan-100/70 bg-cyan-100/16 text-cyan-50"
                    : completed
                      ? "border-cyan-200/36 bg-cyan-200/8 text-cyan-100/75"
                      : "border-white/12 bg-white/[0.035] text-white/42",
                )}
              >
                <Icon className="size-3.5 shrink-0" />
                <span className="break-keep">{label}</span>
              </div>
            );
          })}
        </nav>

        <main
          className={cn(
            "relative mx-auto w-full max-w-4xl overflow-hidden border border-cyan-100/24 bg-slate-950/54 shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_0_42px_rgba(103,232,249,0.13)] backdrop-blur-xl",
            isHud ? "mt-3 rounded-[14px]" : "mt-5 rounded-[22px]",
          )}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-5 h-px bg-cyan-100/20"
          />
          <div
            className={cn(
              "overflow-y-auto px-5 py-5 sm:px-6",
              isHud ? "max-h-[43vh] py-4" : "max-h-[58vh]",
            )}
          >
            {step === 1 ? (
              <div className="space-y-4">
                <div>
                  <p
                    className={cn(
                      "font-bold text-white",
                      isHud ? "text-sm" : "text-lg",
                    )}
                  >
                    관심 있는 글로벌 이슈
                  </p>
                  <p className="mt-1 text-xs font-medium text-white/58 sm:text-sm">
                    뉴스 추천의 첫 좌표가 될 주제를 선택해주세요.
                  </p>
                </div>
                <div
                  className={cn(
                    "grid",
                    isHud ? "gap-2" : "gap-3 lg:grid-cols-2",
                  )}
                >
                  {INTEREST_GROUPS.map((group) => (
                    <OptionGroup
                      key={group.code}
                      group={group}
                      selectedCodes={profile.interestTopicCodes}
                      onToggle={toggleInterestTopic}
                    />
                  ))}
                </div>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="space-y-6">
                <section className="space-y-3">
                  <div>
                    <p
                      className={cn(
                        "font-bold text-white",
                        isHud ? "text-sm" : "text-lg",
                      )}
                    >
                      현재 상태
                    </p>
                    <p className="mt-1 text-xs font-medium text-white/58 sm:text-sm">
                      지금의 활동 상태를 하나 선택해주세요.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {CAREER_STATUS_OPTIONS.map((option) => (
                      <OptionChip
                        key={option.code}
                        option={option}
                        selected={profile.careerStatus === option.code}
                        onClick={() => setCareerStatus(option.code)}
                      />
                    ))}
                  </div>
                </section>

                <section className="space-y-3">
                  <div>
                    <p
                      className={cn(
                        "font-bold text-white",
                        isHud ? "text-sm" : "text-lg",
                      )}
                    >
                      설명 방식
                    </p>
                    <p className="mt-1 text-xs font-medium text-white/58 sm:text-sm">
                      이슈를 받아볼 설명 난이도를 선택해주세요.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {EXPLANATION_LEVEL_OPTIONS.map((option) => (
                      <OptionChip
                        key={option.code}
                        option={option}
                        selected={profile.explanationLevel === option.code}
                        onClick={() => setExplanationLevel(option.code)}
                      />
                    ))}
                  </div>
                </section>

                <section className="space-y-3">
                  <div>
                    <p
                      className={cn(
                        "font-bold text-white",
                        isHud ? "text-sm" : "text-lg",
                      )}
                    >
                      활동 / 역할
                    </p>
                    <p className="mt-1 text-xs font-medium text-white/58 sm:text-sm">
                      지금의 활동과 가까운 역할을 선택해주세요.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {ROLE_OPTIONS.map((option) => (
                      <OptionChip
                        key={option.code}
                        option={option}
                        selected={profile.roleCategoryCodes.includes(
                          option.code,
                        )}
                        onClick={() => toggleRoleCategory(option.code)}
                      />
                    ))}
                  </div>
                </section>

              </div>
            ) : null}

            {step === 3 ? (
              <div className="space-y-4">
                <section className="space-y-3">
                  <div>
                    <p
                      className={cn(
                        "font-bold text-white",
                        isHud ? "text-sm" : "text-lg",
                      )}
                    >
                      산업군
                    </p>
                    <p className="mt-1 text-xs font-medium text-white/58 sm:text-sm">
                      업무나 관심사와 가까운 산업을 골라주세요.
                    </p>
                  </div>
                  <div
                    className={cn(
                      "grid",
                      isHud ? "gap-2" : "gap-3 lg:grid-cols-2",
                    )}
                  >
                    {INDUSTRY_GROUPS.map((group) => (
                      <OptionGroup
                        key={group.code}
                        group={group}
                        selectedCodes={profile.industryCategoryCodes}
                        onToggle={toggleIndustryCategory}
                      />
                    ))}
                  </div>
                </section>
              </div>
            ) : null}

            {step === 4 ? (
              <div className="space-y-4">
                <div>
                  <p
                    className={cn(
                      "font-bold text-white",
                      isHud ? "text-sm" : "text-lg",
                    )}
                  >
                    보유 포트폴리오
                  </p>
                  <p className="mt-1 text-xs font-medium text-white/58 sm:text-sm">
                    관련 이슈 감지를 위해 해당되는 자산만 선택해주세요.
                  </p>
                </div>
                <div
                  className={cn(
                    "grid",
                    isHud ? "gap-2" : "gap-3 lg:grid-cols-2",
                  )}
                >
                  {ASSET_GROUPS.map((group) => (
                    <OptionGroup
                      key={group.code}
                      group={group}
                      selectedCodes={profile.assetTopicCodes}
                      onToggle={toggleAssetTopic}
                      includeParent
                    />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </main>

        <footer
          className={cn(
            "mx-auto flex w-full max-w-4xl items-center justify-between gap-3",
            isHud ? "mt-3" : "mt-5",
          )}
        >
          <button
            type="button"
            onClick={onPrev}
            disabled={step === 1 || isCompleting}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/18 bg-white/[0.05] px-4 text-sm font-semibold text-white/75 transition hover:bg-white/12 hover:text-white disabled:pointer-events-none disabled:opacity-35"
          >
            <ChevronLeft className="size-4" />
            이전
          </button>

          <div className="text-xs font-semibold text-cyan-100/60">
            {step} / {SURVEY_STEPS.length}
          </div>

          {step === SURVEY_STEPS.length ? (
            <button
              type="button"
              onClick={onComplete}
              disabled={!canComplete || isCompleting}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-cyan-100/55 bg-cyan-200/18 px-5 text-sm font-bold text-cyan-50 shadow-[0_0_24px_rgba(103,232,249,0.22)] transition hover:bg-cyan-200/25 disabled:pointer-events-none disabled:opacity-40"
            >
              {isCompleting ? "저장 중" : "저장 후 시작"}
              <Check className="size-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onNext}
              disabled={!canMoveNext || isCompleting}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-cyan-100/55 bg-cyan-200/18 px-5 text-sm font-bold text-cyan-50 shadow-[0_0_24px_rgba(103,232,249,0.22)] transition hover:bg-cyan-200/25 disabled:pointer-events-none disabled:opacity-40"
            >
              다음
              <ChevronRight className="size-4" />
            </button>
          )}
        </footer>
      </div>
    </div>
    </div>
  );
}
