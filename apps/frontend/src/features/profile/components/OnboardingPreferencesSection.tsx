"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BriefcaseBusiness,
  ChevronRight,
  LoaderCircle,
  Radar,
  Sparkles,
  UserRoundCog,
  WalletCards,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import {
  ADVANCED_ASSET_GROUPS,
  ADVANCED_INDUSTRY_GROUPS,
  ADVANCED_INTEREST_GROUPS,
  CAREER_STATUS_OPTIONS,
  EXPLANATION_LEVEL_OPTIONS,
  INITIAL_ASSET_OPTIONS,
  INITIAL_INTEREST_OPTIONS,
  ROLE_OPTIONS,
  type OnboardingGroup,
  type OnboardingOption,
} from "@/features/onboarding/onboarding-options";
import { useOnboardingSettings } from "@/features/profile/hooks";
import type {
  OnboardingSettings,
  SelectedOnboardingOption,
} from "@/features/profile/types";

type SectionKey = "interest" | "profile" | "role" | "industry" | "asset";

type OnboardingDraft = {
  careerStatus: string;
  explanationLevel: "EASY" | "GENERAL";
  roleCategoryCodes: string[];
  industryCategoryCodes: string[];
  interestTopicCodes: string[];
  assetTopicCodes: string[];
};

type SectionMeta = {
  key: SectionKey;
  title: string;
  description: string;
  icon: LucideIcon;
};

const SECTION_META: SectionMeta[] = [
  {
    key: "interest",
    title: "세부 관심 이슈",
    description: "초기 온보딩보다 더 자세한 뉴스 주제",
    icon: Sparkles,
  },
  {
    key: "profile",
    title: "나의 상황",
    description: "현재 상태와 설명 방식",
    icon: UserRoundCog,
  },
  {
    key: "role",
    title: "나와 가까운 분야",
    description: "뉴스를 볼 때 기준이 되는 역할",
    icon: BriefcaseBusiness,
  },
  {
    key: "industry",
    title: "세부 산업 관심",
    description: "업무나 관심과 가까운 산업",
    icon: Radar,
  },
  {
    key: "asset",
    title: "투자/자산 관심",
    description: "관심 있는 자산과 시장",
    icon: WalletCards,
  },
];

const EMPTY_DRAFT: OnboardingDraft = {
  careerStatus: "",
  explanationLevel: "GENERAL",
  roleCategoryCodes: [],
  industryCategoryCodes: [],
  interestTopicCodes: [],
  assetTopicCodes: [],
};

const OPTION_LABELS = new Map<string, string>(
  [
    ...CAREER_STATUS_OPTIONS,
    ...EXPLANATION_LEVEL_OPTIONS,
    ...ROLE_OPTIONS,
    ...INITIAL_INTEREST_OPTIONS,
    ...INITIAL_ASSET_OPTIONS,
    ...ADVANCED_INTEREST_GROUPS.flatMap((group) => group.options),
    ...ADVANCED_INDUSTRY_GROUPS.flatMap((group) => group.options),
    ...ADVANCED_ASSET_GROUPS.flatMap((group) => [
      { code: group.code, label: group.title },
      ...group.options,
    ]),
  ].map((option) => [option.code, option.label]),
);

function toCodes(options: SelectedOnboardingOption[] | undefined) {
  return options?.map((option) => option.code).filter(Boolean) ?? [];
}

function toSelectedOptions(codes: string[], labels = OPTION_LABELS) {
  return codes.map((code) => ({
    code,
    label: labels.get(code) ?? code,
  }));
}

function settingsToDraft(settings: OnboardingSettings | null): OnboardingDraft {
  if (!settings) return EMPTY_DRAFT;

  return {
    careerStatus: settings.userProfile.careerStatus ?? "",
    explanationLevel: settings.userProfile.explanationLevel ?? "GENERAL",
    roleCategoryCodes: toCodes(settings.jobCategories.roles),
    industryCategoryCodes: toCodes(settings.jobCategories.industries),
    interestTopicCodes: toCodes(settings.interestTopics),
    assetTopicCodes: toCodes(settings.assetTopics),
  };
}

function draftToSettings(
  draft: OnboardingDraft,
  labels = OPTION_LABELS,
): OnboardingSettings {
  return {
    userProfile: {
      careerStatus: draft.careerStatus,
      explanationLevel: draft.explanationLevel,
    },
    jobCategories: {
      roles: toSelectedOptions(draft.roleCategoryCodes, labels),
      industries: toSelectedOptions(draft.industryCategoryCodes, labels),
    },
    interestTopics: toSelectedOptions(draft.interestTopicCodes, labels),
    assetTopics: toSelectedOptions(draft.assetTopicCodes, labels),
  };
}

function toggleCode(codes: string[], code: string) {
  return codes.includes(code)
    ? codes.filter((item) => item !== code)
    : [...codes, code];
}

function toggleRoleCode(codes: string[], code: string) {
  if (code === "ROLE_NONE") {
    return codes.includes(code) ? [] : [code];
  }

  const withoutNone = codes.filter((item) => item !== "ROLE_NONE");
  return toggleCode(withoutNone, code);
}

function summarizeLabels(labels: string[], fallback = "추가하기") {
  if (labels.length === 0) return fallback;
  if (labels.length <= 3) return labels.join(", ");
  return `${labels.slice(0, 3).join(", ")} 외 ${labels.length - 3}개`;
}

function selectedLabels(codes: string[], labels = OPTION_LABELS) {
  return codes.map((code) => labels.get(code) ?? code);
}

function selectedOptions(codes: string[], labels = OPTION_LABELS) {
  return codes.map((code) => ({
    code,
    label: labels.get(code) ?? code,
  }));
}

function OptionChip({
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
      className={cn(
        "rounded-full border px-4 py-2 text-sm font-semibold transition",
        selected
          ? "border-white/18 bg-slate-200/72 text-slate-950"
          : "border-white/12 bg-transparent text-white/44 hover:border-white/24 hover:text-white/76",
      )}
    >
      {option.label}
    </button>
  );
}

function OptionGroups({
  groups,
  selectedCodes,
  onToggle,
}: {
  groups: OnboardingGroup[];
  selectedCodes: string[];
  onToggle: (code: string) => void;
}) {
  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <section key={group.code} className="space-y-3">
          <div className="flex items-center gap-3">
            <h4 className="text-lg font-bold text-white">{group.title}</h4>
            <span className="h-px flex-1 bg-white/10" />
          </div>
          <div className="flex flex-wrap gap-2">
            {group.options.map((option) => (
              <OptionChip
                key={option.code}
                option={option}
                selected={selectedCodes.includes(option.code)}
                onClick={() => onToggle(option.code)}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

type OnboardingPreferencesSectionProps = {
  open: boolean;
  hideError?: boolean;
};

export function OnboardingPreferencesSection({
  open,
  hideError = false,
}: OnboardingPreferencesSectionProps) {
  const { settings, loading, saving, error, saveSettings } =
    useOnboardingSettings(open);
  const [draft, setDraft] = useState<OnboardingDraft>(EMPTY_DRAFT);
  const [activeSection, setActiveSection] = useState<SectionKey | null>(null);

  useEffect(() => {
    setDraft(settingsToDraft(settings));
  }, [settings]);

  const optionLabels = useMemo(() => {
    const labels = new Map(OPTION_LABELS);
    const addOptions = (options: SelectedOnboardingOption[] | undefined) => {
      options?.forEach((option) => {
        if (option.code && option.label) {
          labels.set(option.code, option.label);
        }
      });
    };

    addOptions(settings?.jobCategories.roles);
    addOptions(settings?.jobCategories.industries);
    addOptions(settings?.interestTopics);
    addOptions(settings?.assetTopics);

    return labels;
  }, [settings]);

  const summaries = useMemo(
    () => ({
      interest: summarizeLabels(
        selectedLabels(draft.interestTopicCodes, optionLabels),
      ),
      profile: summarizeLabels(
        [
          optionLabels.get(draft.careerStatus),
          optionLabels.get(draft.explanationLevel),
        ].filter(Boolean) as string[],
      ),
      role: summarizeLabels(
        selectedLabels(draft.roleCategoryCodes, optionLabels),
      ),
      industry: summarizeLabels(
        selectedLabels(draft.industryCategoryCodes, optionLabels),
      ),
      asset: summarizeLabels(
        selectedLabels(draft.assetTopicCodes, optionLabels),
      ),
    }),
    [draft, optionLabels],
  );

  const activeMeta = SECTION_META.find((meta) => meta.key === activeSection);

  const activeSelectedOptions = useMemo(() => {
    if (activeSection === "interest") {
      return selectedOptions(draft.interestTopicCodes, optionLabels);
    }
    if (activeSection === "role") {
      return selectedOptions(draft.roleCategoryCodes, optionLabels);
    }
    if (activeSection === "industry") {
      return selectedOptions(draft.industryCategoryCodes, optionLabels);
    }
    if (activeSection === "asset") {
      return selectedOptions(draft.assetTopicCodes, optionLabels);
    }
    if (activeSection === "profile") {
      return selectedOptions(
        [draft.careerStatus, draft.explanationLevel].filter(Boolean),
        optionLabels,
      );
    }
    return [];
  }, [activeSection, draft, optionLabels]);

  const handleSave = async () => {
    if (
      !draft.careerStatus ||
      !draft.explanationLevel ||
      draft.roleCategoryCodes.length === 0 ||
      draft.interestTopicCodes.length === 0
    ) {
      toast({
        title: "필수 개인화 정보가 필요해요",
        description: "나의 상황, 가까운 분야, 관심 이슈, 설명 방식을 확인해주세요.",
      });
      return;
    }

    try {
      await saveSettings(draftToSettings(draft, optionLabels));
      setActiveSection(null);
      toast({
        title: "온보딩 정보 저장 완료",
        description: "마이페이지의 개인화 정보가 업데이트됐어요.",
      });
    } catch (err) {
      toast({
        title: "온보딩 정보 저장 실패",
        description:
          err instanceof Error
            ? err.message
            : "온보딩 정보 저장에 실패했습니다.",
      });
    }
  };

  const handleCloseEditor = () => {
    setDraft(settingsToDraft(settings));
    setActiveSection(null);
  };

  const handleRemoveActiveOption = (code: string) => {
    if (activeSection === "interest") {
      setDraft((current) => ({
        ...current,
        interestTopicCodes: current.interestTopicCodes.filter(
          (item) => item !== code,
        ),
      }));
      return;
    }

    if (activeSection === "role") {
      setDraft((current) => ({
        ...current,
        roleCategoryCodes: current.roleCategoryCodes.filter(
          (item) => item !== code,
        ),
      }));
      return;
    }

    if (activeSection === "industry") {
      setDraft((current) => ({
        ...current,
        industryCategoryCodes: current.industryCategoryCodes.filter(
          (item) => item !== code,
        ),
      }));
      return;
    }

    if (activeSection === "asset") {
      setDraft((current) => ({
        ...current,
        assetTopicCodes: current.assetTopicCodes.filter(
          (item) => item !== code,
        ),
      }));
    }
  };

  const renderEditor = () => {
    if (!activeSection) return null;

    if (activeSection === "profile") {
      return (
        <div className="space-y-6">
          <section className="space-y-3">
            <h4 className="text-lg font-bold text-white">나의 상황</h4>
            <div className="flex flex-wrap gap-2">
              {CAREER_STATUS_OPTIONS.map((option) => (
                <OptionChip
                  key={option.code}
                  option={option}
                  selected={draft.careerStatus === option.code}
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      careerStatus: option.code,
                    }))
                  }
                />
              ))}
            </div>
          </section>
          <section className="space-y-3">
            <h4 className="text-lg font-bold text-white">설명 방식</h4>
            <div className="flex flex-wrap gap-2">
              {EXPLANATION_LEVEL_OPTIONS.map((option) => (
                <OptionChip
                  key={option.code}
                  option={option}
                  selected={draft.explanationLevel === option.code}
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      explanationLevel: option.code as "EASY" | "GENERAL",
                    }))
                  }
                />
              ))}
            </div>
          </section>
        </div>
      );
    }

    if (activeSection === "role") {
      return (
        <div className="flex flex-wrap gap-2">
          {ROLE_OPTIONS.map((option) => (
            <OptionChip
              key={option.code}
              option={option}
              selected={draft.roleCategoryCodes.includes(option.code)}
              onClick={() =>
                setDraft((current) => ({
                  ...current,
                  roleCategoryCodes: toggleRoleCode(
                    current.roleCategoryCodes,
                    option.code,
                  ),
                }))
              }
            />
          ))}
        </div>
      );
    }

    if (activeSection === "industry") {
      return (
        <OptionGroups
          groups={ADVANCED_INDUSTRY_GROUPS}
          selectedCodes={draft.industryCategoryCodes}
          onToggle={(code) =>
            setDraft((current) => ({
              ...current,
              industryCategoryCodes: toggleCode(
                current.industryCategoryCodes,
                code,
              ),
            }))
          }
        />
      );
    }

    if (activeSection === "asset") {
      return (
        <OptionGroups
          groups={ADVANCED_ASSET_GROUPS}
          selectedCodes={draft.assetTopicCodes}
          onToggle={(code) =>
            setDraft((current) => ({
              ...current,
              assetTopicCodes: toggleCode(current.assetTopicCodes, code),
            }))
          }
        />
      );
    }

    return (
      <OptionGroups
        groups={ADVANCED_INTEREST_GROUPS}
        selectedCodes={draft.interestTopicCodes}
        onToggle={(code) =>
          setDraft((current) => ({
            ...current,
            interestTopicCodes: toggleCode(current.interestTopicCodes, code),
          }))
        }
      />
    );
  };

  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-2xl font-bold text-white">온보딩 정보</h3>
        <p className="mt-1 text-sm text-white/45">
          처음 고른 개인화 기준을 확인하고, 더 자세한 관심 분야를 조정할 수 있어요.
        </p>
      </div>

      {error && !hideError ? (
        <div className="rounded-3xl border border-rose-500/20 bg-rose-500/10 px-5 py-4 text-sm text-rose-100">
          {error}
        </div>
      ) : null}

      <div className="space-y-3">
        {SECTION_META.map((meta) => {
          const Icon = meta.icon;
          return (
            <button
              key={meta.key}
              type="button"
              onClick={() => setActiveSection(meta.key)}
              className="flex w-full items-center gap-4 rounded-3xl border border-white/7 bg-white/[0.035] px-5 py-4 text-left transition hover:bg-white/[0.055] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-100/45"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/[0.055] text-white/48">
                {loading ? (
                  <LoaderCircle className="h-5 w-5 animate-spin" />
                ) : (
                  <Icon className="h-5 w-5" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-bold text-white">
                  {meta.title}
                </span>
                <span className="mt-1 block truncate text-sm font-semibold text-white/48">
                  {loading ? "불러오는 중..." : summaries[meta.key]}
                </span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-white/35 transition-transform" />
            </button>
          );
        })}
      </div>

      {activeSection && activeMeta ? (
        <div className="absolute inset-0 z-30 flex flex-col overflow-hidden bg-[#090e17] text-white">
          <div className="flex shrink-0 items-center justify-between px-5 pt-5 sm:px-8 sm:pt-8">
            <button
              type="button"
              onClick={handleCloseEditor}
              className="flex h-12 w-12 items-center justify-center rounded-full text-white/45 transition hover:bg-white/[0.06] hover:text-white"
              aria-label="편집 화면 닫기"
            >
              <X className="h-7 w-7" />
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-base font-bold text-sky-400 transition hover:bg-sky-400/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : null}
              완료
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-6 [scrollbar-color:rgba(255,255,255,0.24)_transparent] [scrollbar-width:thin] sm:px-8 sm:pb-8 sm:pt-7 [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/20 [&::-webkit-scrollbar-track]:bg-transparent">
            <div className="mb-6 flex items-end justify-between gap-5 sm:mb-7 sm:gap-6">
              <div>
                <p className="text-4xl font-black leading-tight text-white sm:text-5xl">
                  {activeMeta.title}
                </p>
                <p className="mt-3 text-sm font-semibold text-white/45">
                  {activeMeta.description}
                </p>
              </div>
              <span className="shrink-0 text-sm font-bold text-white/55 sm:text-base">
                {activeSelectedOptions.length}개 선택
              </span>
            </div>

            <div className="mb-7 flex min-h-12 flex-nowrap gap-2 overflow-x-auto pb-2 sm:mb-8">
              {activeSelectedOptions.length > 0 ? (
                activeSelectedOptions.map((option) => (
                  <button
                    key={option.code}
                    type="button"
                    onClick={() => handleRemoveActiveOption(option.code)}
                    className="inline-flex shrink-0 items-center gap-2 rounded-full bg-slate-300/70 px-4 py-2 text-sm font-bold text-slate-950 transition hover:bg-slate-200"
                  >
                    {option.label}
                    {activeSection === "profile" ? null : (
                      <X className="h-4 w-4" />
                    )}
                  </button>
                ))
              ) : (
                <p className="py-2 text-sm font-semibold text-white/35">
                  아직 선택한 항목이 없습니다.
                </p>
              )}
            </div>

            <div className="rounded-3xl border border-white/8 bg-white/[0.035] p-5">
              {renderEditor()}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
