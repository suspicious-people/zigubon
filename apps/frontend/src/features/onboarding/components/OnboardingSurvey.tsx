"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import {
  BookOpen,
  BriefcaseBusiness,
  ChevronDown,
  Check,
  Compass,
  ArrowLeft,
  Sparkles,
  Target,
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
import type { ExplanationLevel, SignupProfile } from "@/store/auth-store";
import { cn } from "@/lib/utils";
import {
  CAREER_STATUS_OPTIONS,
  EXPLANATION_LEVEL_OPTIONS,
  INITIAL_ASSET_OPTIONS,
  INITIAL_INTEREST_OPTIONS,
  ROLE_OPTIONS,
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

export type OnboardingStep = 1 | 2 | 3;

const SURVEY_STEPS = [
  { step: 1 as const, label: "나의 상황", icon: BriefcaseBusiness },
  { step: 2 as const, label: "나와 가까운 분야", icon: Compass },
  { step: 3 as const, label: "관심 이슈", icon: Sparkles },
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
  size?: "sm" | "md" | "lg" | "status" | "role" | "asset";
}) {
  const sizeClass = {
    sm: "min-h-8 px-2.5 py-1 text-[10.5px]",
    md: "min-h-8 px-3.5 py-1.5 text-xs",
    lg: "min-h-9 px-4 py-2 text-[12.5px]",
    status: "min-h-11 gap-2 px-4 py-2 text-sm",
    role: "min-h-9 gap-1.5 px-3 py-1.5 text-[11px]",
    asset: "min-h-9 w-full px-2.5 py-1.5 text-[10.5px]",
  }[size];

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex min-h-8 items-center justify-center rounded-full border text-left font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition",
        selected
          ? "border-cyan-100/88 bg-cyan-100/[0.16] text-white shadow-[0_0_20px_rgba(125,211,252,0.24),inset_0_1px_0_rgba(255,255,255,0.16)] focus:outline-none focus:ring-2 focus:ring-cyan-100/55"
          : "border-cyan-100/26 bg-white/[0.055] text-cyan-50/64 hover:border-cyan-100/52 hover:bg-cyan-100/[0.095] hover:text-white focus:outline-none focus:ring-0",
        sizeClass,
      )}
    >
      {option.emoji ? (
        <span className="text-base leading-none" aria-hidden="true">
          {option.emoji}
        </span>
      ) : null}
      <span className="break-keep leading-snug">{option.label}</span>
    </button>
  );
}

function InterestOptionButton({
  option,
  selected,
  onClick,
}: {
  option: OnboardingOption;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={option.description}
      className={cn(
        "group relative inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 py-2 text-left font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition",
        selected
          ? "border-cyan-100/90 bg-cyan-100/[0.18] text-white shadow-[0_0_22px_rgba(125,211,252,0.26),inset_0_1px_0_rgba(255,255,255,0.16)]"
          : "border-cyan-100/28 bg-white/[0.065] text-cyan-50/72 hover:border-cyan-100/58 hover:bg-cyan-100/[0.11] hover:text-white",
      )}
    >
      <span className="text-base leading-none" aria-hidden="true">
        {option.emoji}
      </span>
      <span className="break-keep text-xs leading-snug">{option.label}</span>
      {option.description ? (
        <span className="pointer-events-none absolute left-1/2 top-[calc(100%+0.45rem)] z-30 hidden w-max max-w-[220px] -translate-x-1/2 rounded-xl border border-cyan-100/42 bg-slate-900/96 px-3 py-2 text-center text-[10.5px] font-semibold leading-snug text-cyan-50 shadow-[0_16px_40px_rgba(2,8,23,0.55),0_0_18px_rgba(125,211,252,0.18)] group-hover:block group-focus-visible:block">
          {option.description}
        </span>
      ) : null}
    </button>
  );
}

function SurveyPanel({
  step,
  children,
}: {
  step: (typeof SURVEY_STEPS)[number];
  children: ReactNode;
}) {
  const Icon = step.icon;

  return (
    <section
      className={cn(
        "relative grid h-full min-h-0 grid-rows-[auto_1fr] overflow-hidden border border-cyan-50/74 bg-cyan-50/[0.13] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),inset_0_0_54px_rgba(224,242,254,0.045),0_0_34px_rgba(186,230,253,0.26),0_0_92px_rgba(56,189,248,0.16)] backdrop-blur-xl transition",
        "rounded-[18px]",
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-[18px] opacity-90 shadow-[0_0_24px_rgba(224,242,254,0.28),inset_0_0_28px_rgba(186,230,253,0.12)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-95"
        style={{
          backgroundImage:
            "linear-gradient(180deg, rgba(224,242,254,0.18), rgba(186,230,253,0.055) 30%, rgba(8,47,73,0.12) 100%), radial-gradient(circle at 12% 8%, rgba(255,255,255,0.16), transparent 28%), repeating-linear-gradient(180deg, rgba(255,255,255,0.045) 0 1px, transparent 1px 7px)",
        }}
      />
      <header className="relative z-10 border-b border-cyan-50/22 bg-white/[0.035] px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Icon className="size-4 shrink-0 text-cyan-50 drop-shadow-[0_0_8px_rgba(186,230,253,0.45)]" />
          <h2 className="truncate text-[15px] font-bold text-cyan-50 drop-shadow-[0_0_10px_rgba(186,230,253,0.24)]">
            {step.label}
          </h2>
        </div>
      </header>
      <div
        className={cn(
          "relative z-10 min-h-0 px-3.5 py-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          "overflow-y-auto",
        )}
      >
        {children}
      </div>
    </section>
  );
}

function StepArrowButton({
  direction,
  disabled,
  onClick,
  label,
  onActiveChange,
}: {
  direction: "prev" | "next";
  disabled: boolean;
  onClick: () => void;
  label: string;
  onActiveChange: (direction: "prev" | "next" | null) => void;
}) {
  const isPrev = direction === "prev";
  const gradientId = `onboarding-step-arrow-${direction}`;

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => onActiveChange(direction)}
      onMouseLeave={() => onActiveChange(null)}
      onFocus={() => onActiveChange(direction)}
      onBlur={() => onActiveChange(null)}
      disabled={disabled}
      aria-label={label}
      className={cn(
        "group relative flex w-14 shrink-0 items-center justify-center text-cyan-50/58 transition",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-100/45",
        "disabled:pointer-events-none disabled:opacity-25",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute top-1/2 h-24 w-10 -translate-y-1/2 opacity-0 blur-xl transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100",
          isPrev ? "right-0" : "left-0",
        )}
        style={{
          background:
            "radial-gradient(circle, rgba(186,230,253,0.34), transparent 68%)",
        }}
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className={cn(
          "relative z-10 size-6 transition-all duration-300",
          "drop-shadow-[0_0_0_rgba(186,230,253,0)] group-hover:scale-110 group-hover:drop-shadow-[0_0_10px_rgba(186,230,253,0.78)] group-focus-visible:scale-110",
        )}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="#ecfeff" />
            <stop offset="45%" stopColor="#67e8f9" />
            <stop offset="100%" stopColor="#38bdf8" />
          </linearGradient>
        </defs>
        <path
          d={isPrev ? "M14.5 5L7.5 12L14.5 19" : "M9.5 5L16.5 12L9.5 19"}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.4"
          className="opacity-72 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100"
        />
        <path
          d={isPrev ? "M16.5 12H8" : "M7.5 12H16"}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeLinecap="round"
          strokeWidth="2.4"
          className="opacity-72 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100"
        />
      </svg>
    </button>
  );
}

function ExplanationLevelToggle({
  value,
  onChange,
}: {
  value: ExplanationLevel;
  onChange: (code: string) => void;
}) {
  const isEasy = value === "EASY";

  return (
    <div className="relative grid w-full max-w-[270px] grid-cols-2 overflow-hidden rounded-full border border-cyan-50/24 bg-slate-950/18 p-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),inset_0_0_18px_rgba(186,230,253,0.035)]">
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-y-0.5 left-0.5 w-[calc(50%-0.125rem)] rounded-full border border-cyan-50/56 bg-[linear-gradient(135deg,rgba(236,254,255,0.16),rgba(103,232,249,0.095),rgba(14,165,233,0.11))] shadow-[0_0_16px_rgba(125,211,252,0.18),inset_0_1px_0_rgba(255,255,255,0.16)] transition-transform duration-300",
          isEasy && "translate-x-full",
        )}
      />
      {EXPLANATION_LEVEL_OPTIONS.map((option) => {
        const selected = value === option.code;
        const Icon = option.code === "EASY" ? BookOpen : Target;
        const label = option.code === "EASY" ? "쉽게 풀어 설명" : "핵심 일반 설명";

        return (
          <button
            key={option.code}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.code)}
            className={cn(
              "relative z-10 inline-flex min-h-7 items-center justify-center gap-1.5 rounded-full px-2.5 text-[10.5px] font-bold transition",
              selected
                ? "text-white drop-shadow-[0_0_8px_rgba(186,230,253,0.34)]"
                : "text-cyan-50/48 hover:text-cyan-50/78",
            )}
          >
            <Icon className="size-3 shrink-0" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function OnboardingSurvey({
  profile,
  isCompleting,
  linkedProviderLabel,
  variant = "modal",
  step,
  canMoveNext,
  canComplete,
  onUpdateProfile,
  onPrev,
  onNext,
  onComplete,
  onExit,
}: OnboardingSurveyProps) {
  const [assetOpen, setAssetOpen] = useState(false);
  const [activeArrowDirection, setActiveArrowDirection] = useState<
    "prev" | "next" | null
  >(null);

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
    if (code === "ROLE_NONE") {
      onUpdateProfile({
        roleCategoryCodes: profile.roleCategoryCodes.includes(code)
          ? []
          : [code],
      });
      return;
    }

    onUpdateProfile({
      roleCategoryCodes: toggleValue(
        profile.roleCategoryCodes.filter((item) => item !== "ROLE_NONE"),
        code,
      ),
    });
  };

  const toggleAssetTopic = (code: string) => {
    onUpdateProfile({
      assetTopicCodes: toggleValue(profile.assetTopicCodes, code),
    });
  };
  const isHud = variant === "hud";
  const initialAssetCodes = new Set(
    INITIAL_ASSET_OPTIONS.map((option) => option.code),
  );
  const selectedInitialAssetCount = profile.assetTopicCodes.filter((code) =>
    initialAssetCodes.has(code),
  ).length;
  const currentSurveyStep = SURVEY_STEPS[step - 1] ?? SURVEY_STEPS[0];
  const canMovePrev = step > 1;
  const canMoveForward = step < SURVEY_STEPS.length && canMoveNext;

  return (
    <div
      className={cn(
        "relative flex w-full flex-col items-start",
        isHud ? "max-w-[94vw] gap-3" : "max-w-[96vw] gap-4",
      )}
    >
      {onExit ? (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button
              type="button"
              aria-label="온보딩 뒤로가기"
              className={cn(
                "absolute left-1 top-[-3.25rem] z-20 inline-flex min-h-10 items-center gap-2 rounded-full border border-cyan-100/42 bg-cyan-50/[0.105] px-4 text-xs font-semibold text-cyan-50 shadow-[0_12px_32px_rgba(2,8,23,0.26),0_0_18px_rgba(125,211,252,0.14)] backdrop-blur-md transition-colors hover:border-cyan-50/72 hover:bg-cyan-50/[0.16] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-100/50 sm:text-sm",
                !isHud && "sm:left-2",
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

      <div className="relative w-full text-white">
        <div
          aria-hidden="true"
          className={cn("absolute inset-0 opacity-90", isHud && "hidden")}
          style={{
            backgroundImage:
              "linear-gradient(180deg, rgba(224,242,254,0.12), transparent 18%, rgba(8,47,73,0.12) 100%), linear-gradient(90deg, transparent, rgba(125,211,252,0.12) 50%, transparent), repeating-linear-gradient(180deg, rgba(255,255,255,0.035) 0 1px, transparent 1px 8px)",
            backgroundSize: "auto, auto, auto",
          }}
        />
        <div
          aria-hidden="true"
          className={cn(
            "absolute inset-x-6 top-10 h-px bg-cyan-100/34 shadow-[0_0_16px_rgba(186,230,253,0.32)]",
            isHud && "hidden",
          )}
        />
        <div
          aria-hidden="true"
          className={cn(
            "absolute inset-x-6 bottom-5 h-px bg-cyan-100/26 shadow-[0_0_14px_rgba(186,230,253,0.24)]",
            isHud && "hidden",
          )}
        />
        <div
          aria-hidden="true"
          className={cn(
            "absolute inset-x-7 top-4 h-16 border-x border-t border-cyan-100/38 shadow-[0_0_28px_rgba(125,211,252,0.18)]",
            isHud && "hidden",
          )}
          style={{
            clipPath:
              "polygon(0 0, 100% 0, 95% 100%, 65% 100%, 60% 58%, 40% 58%, 35% 100%, 5% 100%)",
          }}
        />
        <div
          aria-hidden="true"
          className={cn(
            "absolute inset-x-5 bottom-4 h-14 border-x border-b border-cyan-100/30",
            isHud && "hidden",
          )}
          style={{
            clipPath:
              "polygon(4% 0, 35% 0, 39% 42%, 61% 42%, 65% 0, 96% 0, 100% 100%, 0 100%)",
          }}
        />

        <div
          className={cn(
            "relative z-10 grid content-center grid-rows-[auto_auto_auto]",
            isHud
              ? "h-[66vh] min-h-[520px] max-h-[650px]"
              : "h-[78vh] min-h-[580px] max-h-[780px]",
          )}
        >
          {linkedProviderLabel && !isHud ? (
            <p className="absolute right-7 top-5 text-xs font-medium text-cyan-100/66">
              {linkedProviderLabel} 계정 연결이 선택되었습니다.
            </p>
          ) : null}

          <main
            className={cn(
              "mx-auto flex w-full max-w-[min(68vw,650px)] items-stretch justify-center gap-3",
              step === 3
                ? "h-[min(36vh,320px)] min-h-[300px]"
                : "h-[min(48vh,420px)] min-h-[390px]",
            )}
          >
            <StepArrowButton
              direction="prev"
              disabled={!canMovePrev}
              onClick={onPrev}
              label="이전 온보딩 단계"
              onActiveChange={setActiveArrowDirection}
            />

            <div className="relative min-h-0 w-[min(54vw,520px)] shrink-0">
              <div
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute -inset-y-4 -left-20 z-0 w-20 rounded-l-[26px] opacity-0 blur-2xl transition-opacity duration-300",
                  activeArrowDirection === "prev" && "opacity-100",
                )}
                style={{
                  background:
                    "linear-gradient(270deg, rgba(236,254,255,0.44), rgba(103,232,249,0.2) 42%, transparent 100%)",
                }}
              />
              <div
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute -inset-y-4 -right-20 z-0 w-20 rounded-r-[26px] opacity-0 blur-2xl transition-opacity duration-300",
                  activeArrowDirection === "next" && "opacity-100",
                )}
                style={{
                  background:
                    "linear-gradient(90deg, rgba(236,254,255,0.44), rgba(103,232,249,0.2) 42%, transparent 100%)",
                }}
              />
              <div
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute inset-y-2 z-[1] w-0.5 opacity-0 transition-opacity duration-300",
                  activeArrowDirection === "prev" && "-left-2 opacity-100",
                  activeArrowDirection === "next" && "-right-2 opacity-100",
                )}
                style={{
                  background:
                    activeArrowDirection === "prev"
                      ? "linear-gradient(180deg, transparent, rgba(236,254,255,0.66) 18%, rgba(103,232,249,0.44) 50%, rgba(236,254,255,0.66) 82%, transparent)"
                      : "linear-gradient(180deg, transparent, rgba(236,254,255,0.66) 18%, rgba(103,232,249,0.44) 50%, rgba(236,254,255,0.66) 82%, transparent)",
                  boxShadow:
                    activeArrowDirection === "prev"
                      ? "-6px 0 14px rgba(186,230,253,0.24)"
                      : "6px 0 14px rgba(186,230,253,0.24)",
                }}
              />
              <div className="relative z-10 h-full">
                <SurveyPanel step={currentSurveyStep}>
                  {step === 1 ? (
                    <div className="space-y-3">
                      <div>
                        <p className="text-[13px] font-bold text-white">
                          지금 어떤 상황에 가까우세요?
                        </p>
                        <p className="mt-0.5 text-[11px] font-medium text-cyan-50/68">
                          정확하지 않아도 괜찮아요. 나중에 언제든 바꿀 수 있어요.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-3 pt-1">
                        {CAREER_STATUS_OPTIONS.map((option) => (
                          <OptionChip
                            key={option.code}
                            option={option}
                            selected={profile.careerStatus === option.code}
                            onClick={() => setCareerStatus(option.code)}
                            size="status"
                          />
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {step === 2 ? (
                    <div className="space-y-3">
                      <div>
                        <p className="text-[13px] font-bold text-white">
                          나와 가까운 분야를 골라주세요.
                        </p>
                        <p className="mt-0.5 text-[11px] font-medium text-cyan-50/68">
                          가장 가까운 분야를 1~2개만 골라도 충분해요.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {ROLE_OPTIONS.map((option) => (
                          <OptionChip
                            key={option.code}
                            option={option}
                            selected={profile.roleCategoryCodes.includes(
                              option.code,
                            )}
                            onClick={() => toggleRoleCategory(option.code)}
                            size="role"
                          />
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {step === 3 ? (
                    <div>
                      <section className="space-y-2.5">
                        <div>
                          <p className="text-[13px] font-bold text-white">
                            관심 이슈
                          </p>
                          <p className="mt-0.5 text-[11px] font-medium text-cyan-50/68">
                            보고 싶은 뉴스 주제를 1~3개 골라주세요.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {INITIAL_INTEREST_OPTIONS.map((option) => (
                            <InterestOptionButton
                              key={option.code}
                              option={option}
                              selected={profile.interestTopicCodes.includes(
                                option.code,
                              )}
                              onClick={() => toggleInterestTopic(option.code)}
                            />
                          ))}
                        </div>
                      </section>

                      <div className="my-3 h-px bg-cyan-50/20" />

                      <section className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white">
                            설명 방식
                          </p>
                          <p className="mt-0.5 text-[10.5px] font-medium text-cyan-50/62">
                            뉴스를 어떤 톤으로 볼까요?
                          </p>
                        </div>
                        <ExplanationLevelToggle
                          value={profile.explanationLevel}
                          onChange={setExplanationLevel}
                        />
                      </section>
                    </div>
                  ) : null}
                </SurveyPanel>
              </div>
            </div>

            <StepArrowButton
              direction="next"
              disabled={!canMoveForward}
              onClick={onNext}
              label="다음 온보딩 단계"
              onActiveChange={setActiveArrowDirection}
            />
          </main>

          <section
            className={cn(
              "relative z-20 mx-auto mt-1.5 w-[min(54vw,520px)] overflow-hidden rounded-2xl border border-cyan-50/48 bg-cyan-50/[0.095] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_0_28px_rgba(186,230,253,0.2),0_0_62px_rgba(56,189,248,0.12)] backdrop-blur-md transition-all duration-300 ease-out",
              step === 3
                ? "pointer-events-auto translate-y-0 opacity-100"
                : "pointer-events-none translate-y-3 opacity-0",
            )}
            aria-hidden={step !== 3}
          >
            <button
              type="button"
              onClick={() => setAssetOpen((open) => !open)}
              disabled={step !== 3}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-cyan-50/[0.07] disabled:pointer-events-none"
            >
              <span className="flex min-w-0 items-center gap-2">
                <WalletCards className="size-4 shrink-0 text-cyan-50" />
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-cyan-50">
                    투자/자산 관점도 설정할까요?
                  </span>
                  <span className="mt-0.5 block text-[11px] font-medium text-cyan-50/58">
                    선택하지 않아도 바로 시작할 수 있어요.
                  </span>
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {selectedInitialAssetCount > 0 ? (
                  <span className="rounded-full border border-cyan-100/42 bg-cyan-100/[0.12] px-2 py-1 text-[10px] font-bold text-cyan-50">
                    {selectedInitialAssetCount}개 선택
                  </span>
                ) : (
                  <span className="rounded-full border border-cyan-100/24 bg-white/[0.04] px-2 py-1 text-[10px] font-bold text-cyan-50/58">
                    선택
                  </span>
                )}
                <ChevronDown
                  className={cn(
                    "size-4 text-cyan-50/64 transition-transform",
                    assetOpen && "rotate-180",
                  )}
                />
              </span>
            </button>
            <div
              className={cn(
                "grid transition-[grid-template-rows,opacity] duration-300 ease-out",
                assetOpen && step === 3
                  ? "grid-rows-[1fr] opacity-100"
                  : "grid-rows-[0fr] opacity-0",
              )}
            >
              <div className="min-h-0 overflow-hidden">
                <div className="border-t border-cyan-50/16 px-4 py-3">
                  <div className="grid grid-cols-3 gap-2">
                    {INITIAL_ASSET_OPTIONS.map((option) => (
                      <OptionChip
                        key={option.code}
                        option={option}
                        selected={profile.assetTopicCodes.includes(
                          option.code,
                        )}
                        onClick={() => toggleAssetTopic(option.code)}
                        size="asset"
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <footer
            className={cn(
              "mx-auto flex w-[min(54vw,520px)] justify-end transition-all duration-300 ease-out",
              step === 3
                ? "pointer-events-auto translate-y-0 opacity-100"
                : "pointer-events-none translate-y-3 opacity-0",
              isHud ? "mt-2" : "mt-5",
            )}
            aria-hidden={step !== 3}
          >
            <button
              type="button"
              onClick={onComplete}
              disabled={step !== 3 || !canComplete || isCompleting}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-cyan-50/72 bg-cyan-100/[0.18] px-5 text-sm font-bold text-cyan-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_0_26px_rgba(186,230,253,0.26)] transition hover:bg-cyan-100/[0.25] disabled:pointer-events-none disabled:opacity-40"
            >
              {isCompleting ? "저장 중" : "저장 후 시작"}
              <Check className="size-4" />
            </button>
          </footer>
        </div>
      </div>
    </div>
  );
}
