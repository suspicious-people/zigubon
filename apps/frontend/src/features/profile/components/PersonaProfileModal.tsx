"use client";

import { useState, type ReactNode } from "react";
import {
  Building2,
  CheckCircle2,
  LoaderCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  Save,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/overlay/dialog";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import { usePersonas } from "@/features/profile/hooks";
import { useUiStore } from "@/store/ui-store";
import type {
  PersonaCreateRequest,
  PersonaPerspectiveType,
  PersonaProfile,
  SelectedOnboardingOption,
} from "@/features/profile/types";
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
import {
  mapCompanyFeatureTextToKeywords,
  toCompanyKeywordSelections,
} from "@/features/onboarding/company-context-keywords";
import {
  modalFreshInteractivePanelClassName,
  modalFreshPanelClassName,
  modalFreshSurfaceClassName,
} from "@/components/ui/overlay/modal-styles";

type PersonaProfileModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type PersonaProfilePanelProps = {
  open: boolean;
  compact?: boolean;
  onCreateProfile?: () => void;
};

type PersonaDraft = {
  type: PersonaPerspectiveType | null;
  name: string;
  careerStatus: string;
  companyContext: string;
  explanationLevel: "EASY" | "GENERAL";
  roleCategoryCodes: string[];
  industryCategoryCodes: string[];
  interestTopicCodes: string[];
  assetTopicCodes: string[];
};

const PERSONA_TYPE_LABELS: Record<PersonaPerspectiveType, string> = {
  PERSON: "개인",
  COMPANY: "기업",
};

const DEFAULT_PERSONA_DRAFT: PersonaDraft = {
  type: null,
  name: "",
  careerStatus: "OTHER",
  companyContext: "",
  explanationLevel: "GENERAL",
  roleCategoryCodes: [],
  industryCategoryCodes: [],
  interestTopicCodes: [],
  assetTopicCodes: [],
};

const CAREER_STATUS_LABELS = new Map(
  CAREER_STATUS_OPTIONS.map((option) => [option.code, option.label]),
);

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

const ASSET_PARENT_CODE_BY_GROUP_CODE: Record<string, string> = {
  ASSET_DOMESTIC_STOCK: "ASSET_DOMESTIC_STOCK",
  ASSET_US_GLOBAL_STOCK: "ASSET_GLOBAL_STOCK",
  ASSET_CRYPTO: "ASSET_CRYPTO",
  ASSET_COMMODITY_FX: "ASSET_FX_GOLD_COMMODITY",
  ASSET_SAFE: "ASSET_BONDS_RATES_DEPOSITS",
  ASSET_REAL_ESTATE: "ASSET_REAL_ESTATE_REITS",
};

const INTEREST_PARENT_CODE_BY_OPTION_CODE = new Map(
  ADVANCED_INTEREST_GROUPS.flatMap((group) =>
    group.options.map((option) => [option.code, group.code] as const),
  ),
);

const ASSET_PARENT_CODE_BY_OPTION_CODE = new Map(
  ADVANCED_ASSET_GROUPS.flatMap((group) =>
    group.options.map(
      (option) =>
        [
          option.code,
          ASSET_PARENT_CODE_BY_GROUP_CODE[group.code] ?? group.code,
        ] as const,
    ),
  ),
);

function toCodes(options: SelectedOnboardingOption[] | undefined) {
  return options?.map((option) => option.code).filter(Boolean) ?? [];
}

function toSelectedOptions(codes: string[]) {
  return codes.map((code) => ({
    code,
    label: OPTION_LABELS.get(code) ?? code,
  }));
}

function withParentCodes(
  codes: string[],
  parentCodeByOptionCode: Map<string, string>,
) {
  const normalizedCodes = new Set(codes);

  codes.forEach((code) => {
    const parentCode = parentCodeByOptionCode.get(code);
    if (parentCode) {
      normalizedCodes.add(parentCode);
    }
  });

  return Array.from(normalizedCodes);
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

function toggleParentCode(
  codes: string[],
  parentCode: string,
  childCodes: string[],
) {
  if (codes.includes(parentCode)) {
    return codes.filter(
      (item) => item !== parentCode && !childCodes.includes(item),
    );
  }

  return [...codes, parentCode];
}

function toggleChildCodeWithParent(
  codes: string[],
  code: string,
  parentCode: string,
) {
  if (codes.includes(code)) {
    return codes.filter((item) => item !== code);
  }

  return Array.from(new Set([...codes, parentCode, code]));
}

function summaryCount(codes: string[], fallback = "미설정") {
  if (codes.length === 0) return fallback;
  if (codes.length <= 2) {
    return codes.map((code) => OPTION_LABELS.get(code) ?? code).join(", ");
  }
  return `${codes
    .slice(0, 2)
    .map((code) => OPTION_LABELS.get(code) ?? code)
    .join(", ")} 외 ${codes.length - 2}개`;
}

function summaryLabels(values: string[], fallback = "미설정") {
  const normalizedValues = Array.from(
    new Set(values.map((value) => value.trim()).filter(Boolean)),
  );
  if (normalizedValues.length === 0) return fallback;
  if (normalizedValues.length <= 2) return normalizedValues.join(", ");
  return `${normalizedValues.slice(0, 2).join(", ")} 외 ${
    normalizedValues.length - 2
  }개`;
}

function explanationLabel(value: "EASY" | "GENERAL") {
  return value === "EASY" ? "쉽게 풀어 설명" : "핵심 일반 설명";
}

function personaToDraft(persona: PersonaProfile): PersonaDraft {
  return {
    type: persona.perspectiveType,
    name: persona.name,
    careerStatus: persona.personProfile?.careerStatus ?? "OTHER",
    companyContext: persona.companyProfile?.companyContext ?? "",
    explanationLevel: persona.explanationLevel,
    roleCategoryCodes: toCodes(persona.jobCategories?.roles),
    industryCategoryCodes: toCodes(persona.jobCategories?.industries),
    interestTopicCodes: withParentCodes(
      toCodes(persona.interestTopics),
      INTEREST_PARENT_CODE_BY_OPTION_CODE,
    ),
    assetTopicCodes: withParentCodes(
      toCodes(persona.assetTopics),
      ASSET_PARENT_CODE_BY_OPTION_CODE,
    ),
  };
}

function buildPersonaPayload(
  persona: PersonaProfile | null,
  draft: PersonaDraft,
): PersonaCreateRequest {
  const type = draft.type ?? persona?.perspectiveType ?? "PERSON";
  const base = {
    name: draft.name.trim(),
    perspectiveType: type,
    explanationLevel: draft.explanationLevel,
    interestTopics: toSelectedOptions(
      withParentCodes(
        draft.interestTopicCodes,
        INTEREST_PARENT_CODE_BY_OPTION_CODE,
      ),
    ),
    assetTopics: toSelectedOptions(
      withParentCodes(draft.assetTopicCodes, ASSET_PARENT_CODE_BY_OPTION_CODE),
    ),
  };

  if (type === "COMPANY") {
    return {
      ...base,
      perspectiveType: "COMPANY",
      personProfile: null,
      companyProfile: {
        companyContext: draft.companyContext.trim(),
        keywords: toCompanyKeywordSelections(
          mapCompanyFeatureTextToKeywords(draft.companyContext),
        ),
      },
      jobCategories: null,
    };
  }

  return {
    ...base,
    perspectiveType: "PERSON",
    personProfile: {
      ageGroup: persona?.personProfile?.ageGroup ?? null,
      careerStatus: draft.careerStatus,
    },
    companyProfile: null,
    jobCategories: {
      roles: toSelectedOptions(draft.roleCategoryCodes),
      industries: toSelectedOptions(draft.industryCategoryCodes),
    },
  };
}

function ExplanationOptionButtons({
  value,
  onChange,
}: {
  value: "EASY" | "GENERAL";
  onChange: (value: "EASY" | "GENERAL") => void;
}) {
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-full border border-white/10 bg-white/[0.04] p-0.5 ring-1 ring-white/7">
      {EXPLANATION_LEVEL_OPTIONS.map((option) => {
        const selected = value === option.code;
        return (
          <button
            key={option.code}
            type="button"
            onClick={() => onChange(option.code as "EASY" | "GENERAL")}
            className={cn(
              "rounded-full px-3 py-2 text-xs font-bold transition",
              selected
                ? "bg-cyan-100/[0.14] text-cyan-50"
                : "text-white/45 hover:text-white/76",
            )}
          >
            {explanationLabel(option.code as "EASY" | "GENERAL")}
          </button>
        );
      })}
    </div>
  );
}

function isEmptyInfoValue(value: string) {
  return value === "미설정" || value === "선택 안 함";
}

function InfoItem({
  label,
  value,
  multiline = false,
  highlighted = false,
}: {
  label: string;
  value: string;
  multiline?: boolean;
  highlighted?: boolean;
}) {
  const isEmpty = isEmptyInfoValue(value);

  return (
    <div
      className={cn(
        "rounded-[1.05rem] border border-transparent bg-white/[0.04] px-3 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.07)] ring-1 ring-white/7",
        highlighted && "border-cyan-200/18 bg-cyan-300/[0.07] ring-cyan-100/16",
      )}
    >
      <p
        className={cn(
          "text-xs font-black text-white/36",
          highlighted && "text-cyan-50/58",
        )}
      >
        {label}
      </p>
      <p
        className={cn(
          "mt-0.5 text-sm font-bold",
          multiline
            ? "line-clamp-5 min-h-[6.25rem] leading-relaxed"
            : "truncate",
          isEmpty
            ? "text-white/36"
            : highlighted
              ? "text-cyan-50/90"
              : "text-white/82",
        )}
      >
        {value}
      </p>
    </div>
  );
}

function EditOptionChip({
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
        "rounded-full border px-3 py-1.5 text-xs font-bold transition",
        selected
          ? "border-teal-200/55 bg-sky-200/[0.11] text-sky-50/86"
          : "border-white/10 bg-white/[0.025] text-white/45 hover:border-cyan-100/26 hover:text-white/76",
      )}
    >
      {option.label}
    </button>
  );
}

function EditSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-[1.2rem] border border-transparent bg-white/[0.035] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.07)] ring-1 ring-white/7">
      <h5 className="text-sm font-black text-white">{title}</h5>
      {children}
    </section>
  );
}

function EditOptionGroups({
  groups,
  selectedCodes,
  onToggle,
  getParentCode,
  onToggleParent,
}: {
  groups: OnboardingGroup[];
  selectedCodes: string[];
  onToggle: (code: string, group: OnboardingGroup) => void;
  getParentCode?: (group: OnboardingGroup) => string;
  onToggleParent?: (group: OnboardingGroup) => void;
}) {
  return (
    <div className="space-y-4">
      {groups.map((group) => {
        const parentCode = getParentCode?.(group);

        return (
          <div key={group.code} className="space-y-2">
            <div className="flex items-center gap-2">
              <p className="text-xs font-black text-white/72">{group.title}</p>
              <span className="h-px flex-1 bg-white/10" />
            </div>
            <div className="flex flex-wrap gap-2">
              {parentCode && onToggleParent ? (
                <EditOptionChip
                  option={{ code: parentCode, label: "전체" }}
                  selected={selectedCodes.includes(parentCode)}
                  onClick={() => onToggleParent(group)}
                />
              ) : null}
              {group.options.map((option) => (
                <EditOptionChip
                  key={option.code}
                  option={option}
                  selected={selectedCodes.includes(option.code)}
                  onClick={() => onToggle(option.code, group)}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function PersonaOnboardingEditFields({
  draft,
  onChange,
}: {
  draft: PersonaDraft;
  onChange: (draft: PersonaDraft) => void;
}) {
  return (
    <div className="space-y-4">
      <EditSection title="나의 상황">
        <div className="flex flex-wrap gap-2">
          {CAREER_STATUS_OPTIONS.map((option) => (
            <EditOptionChip
              key={option.code}
              option={option}
              selected={draft.careerStatus === option.code}
              onClick={() => onChange({ ...draft, careerStatus: option.code })}
            />
          ))}
        </div>
      </EditSection>

      <EditSection title="내 직무/산업">
        <div className="space-y-4">
          <div>
            <p className="mb-2 text-xs font-black text-white/72">
              나와 가까운 분야
            </p>
            <div className="flex flex-wrap gap-2">
              {ROLE_OPTIONS.map((option) => (
                <EditOptionChip
                  key={option.code}
                  option={option}
                  selected={draft.roleCategoryCodes.includes(option.code)}
                  onClick={() =>
                    onChange({
                      ...draft,
                      roleCategoryCodes: toggleRoleCode(
                        draft.roleCategoryCodes,
                        option.code,
                      ),
                    })
                  }
                />
              ))}
            </div>
          </div>

          <EditOptionGroups
            groups={ADVANCED_INDUSTRY_GROUPS}
            selectedCodes={draft.industryCategoryCodes}
            onToggle={(code) =>
              onChange({
                ...draft,
                industryCategoryCodes: toggleCode(
                  draft.industryCategoryCodes,
                  code,
                ),
              })
            }
          />
        </div>
      </EditSection>

      <EditSection title="관심 이슈 및 설명 방식">
        <div className="space-y-5">
          <EditOptionGroups
            groups={ADVANCED_INTEREST_GROUPS}
            selectedCodes={draft.interestTopicCodes}
            getParentCode={(group) => group.code}
            onToggleParent={(group) =>
              onChange({
                ...draft,
                interestTopicCodes: toggleParentCode(
                  draft.interestTopicCodes,
                  group.code,
                  group.options.map((option) => option.code),
                ),
              })
            }
            onToggle={(code, group) =>
              onChange({
                ...draft,
                interestTopicCodes: toggleChildCodeWithParent(
                  draft.interestTopicCodes,
                  code,
                  group.code,
                ),
              })
            }
          />
          <div className="border-t border-white/10 pt-4">
            <p className="mb-2 text-xs font-black text-white/72">설명 방식</p>
            <ExplanationOptionButtons
              value={draft.explanationLevel}
              onChange={(explanationLevel) =>
                onChange({ ...draft, explanationLevel })
              }
            />
          </div>
        </div>
      </EditSection>

      <EditSection title="투자/자산 관심">
        <EditOptionGroups
          groups={ADVANCED_ASSET_GROUPS}
          selectedCodes={draft.assetTopicCodes}
          getParentCode={(group) =>
            ASSET_PARENT_CODE_BY_GROUP_CODE[group.code] ?? group.code
          }
          onToggleParent={(group) => {
            const parentCode =
              ASSET_PARENT_CODE_BY_GROUP_CODE[group.code] ?? group.code;

            onChange({
              ...draft,
              assetTopicCodes: toggleParentCode(
                draft.assetTopicCodes,
                parentCode,
                group.options.map((option) => option.code),
              ),
            });
          }}
          onToggle={(code, group) => {
            const parentCode =
              ASSET_PARENT_CODE_BY_GROUP_CODE[group.code] ?? group.code;

            onChange({
              ...draft,
              assetTopicCodes: toggleChildCodeWithParent(
                draft.assetTopicCodes,
                code,
                parentCode,
              ),
            });
          }}
        />
      </EditSection>
    </div>
  );
}

function PersonaCard({
  persona,
  saving,
  editing,
  editDraft,
  confirmingDelete,
  onStartEdit,
  onChangeEditDraft,
  onCancelEdit,
  onSave,
  onUse,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  persona: PersonaProfile;
  saving: boolean;
  editing: boolean;
  editDraft: PersonaDraft;
  confirmingDelete: boolean;
  onStartEdit: () => void;
  onChangeEditDraft: (draft: PersonaDraft) => void;
  onCancelEdit: () => void;
  onSave: () => void;
  onUse: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  const isCompany = persona.perspectiveType === "COMPANY";
  const Icon = isCompany ? Building2 : UserRound;
  const disabled = saving;
  const [menuOpen, setMenuOpen] = useState(false);
  const careerStatus =
    CAREER_STATUS_LABELS.get(persona.personProfile?.careerStatus ?? "") ??
    "미설정";
  const roleSummary = summaryCount(toCodes(persona.jobCategories?.roles));
  const interestSummary = summaryCount(toCodes(persona.interestTopics));
  const companyContext = persona.companyProfile?.companyContext?.trim() ?? "";
  const derivedCompanyKeywords = toCompanyKeywordSelections(
    mapCompanyFeatureTextToKeywords(companyContext),
  );
  const companyKeywords =
    persona.companyProfile?.keywords ?? derivedCompanyKeywords;
  const companyIndustrySummary = summaryLabels(
    companyKeywords.industries.map((keyword) => keyword.label),
  );
  const personalSummaryParts = [
    careerStatus !== "미설정" ? careerStatus : null,
    roleSummary !== "미설정" ? roleSummary : null,
    interestSummary !== "미설정" ? `${interestSummary} 중심` : null,
  ].filter(Boolean);
  const personalSummary =
    personalSummaryParts.length > 0
      ? personalSummaryParts.join(" · ")
      : "설정 미완료";
  const summaryValue = isCompany ? companyContext || "미설정" : personalSummary;
  const metaItem = isCompany
    ? { label: "산업", value: companyIndustrySummary }
    : { label: "현재 상태", value: careerStatus };

  const handleStartEdit = () => {
    setMenuOpen(false);
    onStartEdit();
  };

  const handleAskDelete = () => {
    setMenuOpen(false);
    onAskDelete();
  };

  return (
    <article
      className={cn(
        modalFreshInteractivePanelClassName,
        "relative flex min-h-[18.5rem] flex-col gap-4 overflow-hidden px-4 py-4",
        (editing || confirmingDelete) && "sm:col-span-2 xl:col-span-3",
        persona.isDefault &&
          "border-cyan-300/55 bg-cyan-500/10 ring-cyan-200/28 shadow-[0_22px_54px_rgba(8,145,178,0.18),0_0_0_1px_rgba(125,211,252,0.16),inset_0_1px_0_rgba(255,255,255,0.16)]",
      )}
    >
      {persona.isDefault ? (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-cyan-100/85 to-transparent"
          />
        </>
      ) : null}
      <div className="flex min-w-0 items-start gap-3">
        <span
          className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-[1rem] border border-cyan-100/28 bg-cyan-100/9 text-cyan-50/76 shadow-[0_0_18px_rgba(103,232,249,0.12)]",
            persona.isDefault &&
              "border-cyan-100/46 bg-cyan-100/[0.13] text-cyan-50 shadow-[0_0_26px_rgba(103,232,249,0.2)]",
          )}
        >
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h4 className="truncate text-lg font-black leading-tight text-white">
            {persona.name}
          </h4>
          <div className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="inline-flex max-w-full rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[0.68rem] font-bold text-white/52 ring-1 ring-white/7">
              {PERSONA_TYPE_LABELS[persona.perspectiveType]} 관점
            </span>
            {persona.isDefault ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-cyan-200/35 bg-cyan-300/14 px-2 py-0.5 text-[0.68rem] font-bold text-cyan-50">
                <CheckCircle2 className="h-3 w-3" />
                현재 사용
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {editing ? (
        <div className="mt-4 space-y-4 rounded-[1.2rem] border border-transparent bg-white/[0.035] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.07)] ring-1 ring-white/7">
          <label className="block">
            <span className="text-sm font-bold text-white/76">프로필 이름</span>
            <input
              value={editDraft.name}
              onChange={(event) =>
                onChangeEditDraft({
                  ...editDraft,
                  name: event.target.value,
                })
              }
              className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-slate-950/42 px-3 text-sm font-semibold text-white outline-none transition focus:border-cyan-100/32 focus:ring-2 focus:ring-cyan-200/20"
            />
          </label>

          {isCompany ? (
            <>
              <label className="block">
                <span className="text-sm font-bold text-white/76">
                  회사 설명
                </span>
                <textarea
                  value={editDraft.companyContext}
                  onChange={(event) =>
                    onChangeEditDraft({
                      ...editDraft,
                      companyContext: event.target.value,
                    })
                  }
                  rows={4}
                  className="mt-2 w-full resize-none rounded-xl border border-white/10 bg-slate-950/42 px-3 py-2 text-sm text-white outline-none transition focus:border-cyan-100/32 focus:ring-2 focus:ring-cyan-200/20"
                />
              </label>

              <section className="space-y-2">
                <p className="text-sm font-bold text-white/76">설명 방식</p>
                <ExplanationOptionButtons
                  value={editDraft.explanationLevel}
                  onChange={(explanationLevel) =>
                    onChangeEditDraft({ ...editDraft, explanationLevel })
                  }
                />
              </section>
            </>
          ) : (
            <PersonaOnboardingEditFields
              draft={editDraft}
              onChange={onChangeEditDraft}
            />
          )}
        </div>
      ) : (
        <div className="grid gap-2">
          <InfoItem
            label="요약"
            value={summaryValue}
            multiline
            highlighted={persona.isDefault}
          />
          <InfoItem
            label={metaItem.label}
            value={metaItem.value}
            highlighted={persona.isDefault}
          />
        </div>
      )}

      {confirmingDelete || editing ? (
        <div className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t border-white/10 pt-3">
          {confirmingDelete ? (
            <>
              <span className="mr-auto text-xs font-semibold text-white/42">
                이 프로필을 삭제할까요?
              </span>
              <button
                type="button"
                onClick={onCancelDelete}
                disabled={disabled}
                className="rounded-full px-3 py-2 text-xs font-bold text-white/45 transition hover:bg-white/[0.06] hover:text-white"
              >
                취소
              </button>
              <button
                type="button"
                onClick={onConfirmDelete}
                disabled={disabled}
                className="rounded-full border border-rose-300/25 bg-rose-400/12 px-3 py-2 text-xs font-bold text-rose-100 transition hover:bg-rose-400/18 disabled:opacity-45"
              >
                삭제 확인
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onCancelEdit}
                disabled={disabled}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold text-white/45 transition hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
                취소
              </button>
              <button
                type="button"
                onClick={onSave}
                disabled={disabled || editDraft.name.trim().length === 0}
                className="inline-flex items-center gap-1.5 rounded-full border border-cyan-100/26 bg-cyan-100/8 px-3 py-2 text-xs font-bold text-cyan-50/78 transition hover:bg-cyan-100/14 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Save className="h-3.5 w-3.5" />
                저장
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-white/10 pt-3">
          {persona.isDefault ? (
            <span aria-hidden="true" />
          ) : (
            <button
              type="button"
              onClick={onUse}
              disabled={disabled}
              className="inline-flex h-9 items-center rounded-full border border-cyan-100/26 bg-cyan-100/8 px-3 text-xs font-black text-cyan-50/78 transition hover:bg-cyan-100/14 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
            >
              이 프로필 사용
            </button>
          )}
          <div className="relative flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={handleStartEdit}
              disabled={disabled}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white/54 transition hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
              aria-label={`${persona.name} 수정`}
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((current) => !current)}
              disabled={disabled}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white/54 transition hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
              aria-label="프로필 추가 작업"
            >
              <MoreHorizontal className="h-[1.125rem] w-[1.125rem]" />
            </button>
            {menuOpen ? (
              <div className="absolute bottom-11 right-0 z-20 w-40 rounded-2xl border border-transparent bg-slate-950/86 p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_24px_60px_rgba(2,8,23,0.46)] ring-1 ring-white/10 backdrop-blur-xl">
                <button
                  type="button"
                  onClick={handleAskDelete}
                  disabled={persona.isDefault}
                  title={
                    persona.isDefault
                      ? "현재 사용 중인 프로필은 다른 프로필을 먼저 선택한 뒤 삭제할 수 있어요."
                      : undefined
                  }
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-rose-100/78 transition hover:bg-rose-400/10 hover:text-rose-100 disabled:cursor-not-allowed disabled:text-white/28 disabled:hover:bg-transparent"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  삭제
                </button>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </article>
  );
}

function AddProfileCard({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        modalFreshInteractivePanelClassName,
        "group flex min-h-[18.5rem] flex-col items-center justify-center gap-3 border-dashed border-white/10 px-4 py-4 text-center",
      )}
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-[1rem] border border-cyan-100/28 bg-cyan-100/9 text-cyan-50/76 shadow-[0_0_18px_rgba(103,232,249,0.12)] transition group-hover:scale-105 group-hover:text-white">
        <Plus className="h-5 w-5" />
      </span>
      <span className="text-sm font-black text-white/86">프로필 추가</span>
      <span className="max-w-40 text-xs font-semibold leading-relaxed text-white/45">
        개인 또는 기업 관점의 프로필을 새로 만듭니다.
      </span>
    </button>
  );
}

function PersonaEditView({
  persona,
  draft,
  saving,
  onChange,
  onCancel,
  onSave,
}: {
  persona: PersonaProfile;
  draft: PersonaDraft;
  saving: boolean;
  onChange: (draft: PersonaDraft) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const isCompany = persona.perspectiveType === "COMPANY";

  return (
    <div className="space-y-4">
      <div
        className={cn(
          modalFreshPanelClassName,
          "sticky top-0 z-20 flex flex-wrap items-start justify-between gap-3 p-4",
        )}
      >
        <div className="min-w-0">
          <p className="text-xs font-black text-cyan-50/58">프로필 수정</p>
          <h3 className="mt-1 truncate text-xl font-black text-white">
            {persona.name}
          </h3>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-white/45 transition hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
          >
            <X className="h-3.5 w-3.5" />
            취소
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving || draft.name.trim().length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-cyan-100/26 bg-cyan-100/8 px-3 text-xs font-bold text-cyan-50/78 transition hover:bg-cyan-100/14 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Save className="h-3.5 w-3.5" />
            저장
          </button>
        </div>
      </div>

      <div className="space-y-4 rounded-[1.35rem] border border-transparent bg-white/[0.055] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_14px_34px_rgba(2,8,23,0.14)] ring-1 ring-white/7">
        <label className="block">
          <span className="text-sm font-bold text-white/76">프로필 이름</span>
          <input
            value={draft.name}
            onChange={(event) =>
              onChange({
                ...draft,
                name: event.target.value,
              })
            }
            className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-slate-950/42 px-3 text-sm font-semibold text-white outline-none transition focus:border-cyan-100/32 focus:ring-2 focus:ring-cyan-200/20"
          />
        </label>

        {isCompany ? (
          <>
            <label className="block">
              <span className="text-sm font-bold text-white/76">회사 설명</span>
              <textarea
                value={draft.companyContext}
                onChange={(event) =>
                  onChange({
                    ...draft,
                    companyContext: event.target.value,
                  })
                }
                rows={4}
                className="mt-2 w-full resize-none rounded-xl border border-white/10 bg-slate-950/42 px-3 py-2 text-sm text-white outline-none transition focus:border-cyan-100/32 focus:ring-2 focus:ring-cyan-200/20"
              />
            </label>

            <section className="space-y-2">
              <p className="text-sm font-bold text-white/76">설명 방식</p>
              <ExplanationOptionButtons
                value={draft.explanationLevel}
                onChange={(explanationLevel) =>
                  onChange({ ...draft, explanationLevel })
                }
              />
            </section>
          </>
        ) : (
          <PersonaOnboardingEditFields draft={draft} onChange={onChange} />
        )}
      </div>
    </div>
  );
}

export function PersonaProfilePanel({
  open,
  compact = false,
  onCreateProfile,
}: PersonaProfilePanelProps) {
  const {
    personas,
    loading,
    saving,
    error,
    editPersona,
    removePersona,
    chooseDefaultPersona,
  } = usePersonas(open);
  const notifyPersonaPreferenceChanged = useUiStore(
    (state) => state.notifyPersonaPreferenceChanged,
  );
  const [editingPersonaId, setEditingPersonaId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<PersonaDraft>(
    DEFAULT_PERSONA_DRAFT,
  );
  const [deletingPersonaId, setDeletingPersonaId] = useState<string | null>(
    null,
  );

  const handleSavePersona = async (persona: PersonaProfile) => {
    if (!editDraft.name.trim()) {
      toast({
        title: "프로필 이름이 필요해요",
        description: "프로필 이름을 입력해주세요.",
      });
      return;
    }

    try {
      await editPersona(persona.id, buildPersonaPayload(persona, editDraft));
      setEditingPersonaId(null);
      if (persona.isDefault) {
        notifyPersonaPreferenceChanged();
      }
      toast({
        title: "프로필 수정 완료",
        description: "프로필 정보가 업데이트됐어요.",
      });
    } catch (err) {
      toast({
        title: "프로필 수정 실패",
        description:
          err instanceof Error ? err.message : "프로필을 수정하지 못했습니다.",
      });
    }
  };

  const handleUsePersona = async (persona: PersonaProfile) => {
    if (persona.isDefault) return;

    try {
      await chooseDefaultPersona(persona.id);
      notifyPersonaPreferenceChanged();
      toast({
        title: "현재 프로필 변경 완료",
        description: `${persona.name} 기준으로 맞춤 요약을 봅니다.`,
      });
    } catch (err) {
      toast({
        title: "현재 프로필 변경 실패",
        description:
          err instanceof Error
            ? err.message
            : "현재 프로필을 변경하지 못했습니다.",
      });
    }
  };

  const handleDeletePersona = async (persona: PersonaProfile) => {
    try {
      await removePersona(persona.id);
      setDeletingPersonaId(null);
      toast({
        title: "프로필 삭제 완료",
        description: "선택한 프로필이 삭제됐어요.",
      });
    } catch (err) {
      toast({
        title: "프로필 삭제 실패",
        description:
          err instanceof Error ? err.message : "프로필을 삭제하지 못했습니다.",
      });
    }
  };
  const editingPersona =
    editingPersonaId === null
      ? null
      : (personas.find((persona) => persona.id === editingPersonaId) ?? null);

  return (
    <div className={cn("min-w-0 min-h-0", compact && "flex flex-1 flex-col")}>
      <section
        className={cn(
          "min-w-0 space-y-4",
          compact && "flex min-h-0 flex-1 flex-col",
        )}
      >
        {error ? (
          <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
            {error}
          </div>
        ) : null}

        {editingPersona ? (
          <PersonaEditView
            persona={editingPersona}
            draft={editDraft}
            saving={saving}
            onChange={setEditDraft}
            onCancel={() => setEditingPersonaId(null)}
            onSave={() => void handleSavePersona(editingPersona)}
          />
        ) : (
          <div
            className={cn(
              "grid min-w-0 content-start gap-3 sm:grid-cols-2 xl:grid-cols-3",
              compact &&
                "min-h-0 flex-1 overflow-y-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            )}
          >
            {loading && personas.length === 0 ? (
              <div
                className={cn(
                  modalFreshPanelClassName,
                  "px-5 py-8 text-center text-sm font-semibold text-white/45",
                )}
              >
                <LoaderCircle className="mr-2 inline h-4 w-4 animate-spin" />
                불러오는 중
              </div>
            ) : null}
            {personas.map((persona) => (
              <PersonaCard
                key={persona.id}
                persona={persona}
                saving={saving}
                editing={editingPersonaId === persona.id}
                editDraft={editDraft}
                confirmingDelete={deletingPersonaId === persona.id}
                onStartEdit={() => {
                  setDeletingPersonaId(null);
                  setEditingPersonaId(persona.id);
                  setEditDraft(personaToDraft(persona));
                }}
                onChangeEditDraft={setEditDraft}
                onCancelEdit={() => setEditingPersonaId(null)}
                onSave={() => void handleSavePersona(persona)}
                onUse={() => void handleUsePersona(persona)}
                onAskDelete={() => {
                  setEditingPersonaId(null);
                  setDeletingPersonaId(persona.id);
                }}
                onCancelDelete={() => setDeletingPersonaId(null)}
                onConfirmDelete={() => void handleDeletePersona(persona)}
              />
            ))}
            {!loading && onCreateProfile ? (
              <AddProfileCard onClick={onCreateProfile} />
            ) : null}
            {!loading && personas.length === 0 && !onCreateProfile ? (
              <div
                className={cn(
                  modalFreshPanelClassName,
                  "px-5 py-8 text-center text-sm font-semibold text-white/45 sm:col-span-2 xl:col-span-3",
                )}
              >
                아직 표시할 프로필이 없습니다.
              </div>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}

export function PersonaProfileModal({
  open,
  onOpenChange,
}: PersonaProfileModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "grid max-h-[90vh] !w-[min(92vw,64rem)] !max-w-[64rem] grid-rows-[auto_minmax(0,1fr)] overflow-hidden p-8 focus:outline-none sm:p-10",
          modalFreshSurfaceClassName,
        )}
        style={{
          backgroundImage:
            "radial-gradient(circle at 0% 0%, rgba(255,255,255,0.18), rgba(255,255,255,0.08) 18%, transparent 42%)",
        }}
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <DialogTitle className="sr-only">프로필</DialogTitle>
        <PersonaProfilePanel open={open} />
      </DialogContent>
    </Dialog>
  );
}
