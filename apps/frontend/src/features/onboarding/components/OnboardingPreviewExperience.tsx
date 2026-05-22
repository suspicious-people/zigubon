"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Building2,
  ExternalLink,
  LoaderCircle,
  RefreshCcw,
  Search,
  UserRound,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useAuthStore,
  type PersonaPerspectiveType,
  type SocialProvider,
  type SignupProfile,
  type UserRole,
} from "@/store/auth-store";
import {
  isSignupModalActive,
  useUiStore,
  type OnboardingModalView,
} from "@/store/ui-store";
import { toast } from "@/hooks/use-toast";
import { API_BASE_URL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { SignupModal } from "@/features/auth/components/SignupModal";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay/dialog";
import { OnboardingCockpitFrame } from "@/features/onboarding/components/OnboardingCockpitFrame";
import {
  ExplanationLevelToggle,
  OnboardingSurvey,
  type OnboardingStep,
} from "@/features/onboarding/components/OnboardingSurvey";
import {
  SOCIAL_LINK_CONFIRM_STORAGE_KEY,
  SOCIAL_LINK_INTENT_STORAGE_KEY,
  type SocialLinkConfirmState,
} from "@/features/auth/constants";
import {
  CAREER_STATUS_OPTIONS,
  buildSignupOnboardingPayload,
} from "@/features/onboarding/onboarding-options";
import {
  hasCompanyKeywords,
  mapCompanyFeatureTextToKeywords,
  normalizeCompanyExtractedContext,
  type CompanyExtractedContext,
} from "@/features/onboarding/company-context-keywords";
import {
  createCompanyContextDraft,
  createSignupCompanyContextDraft,
  type CompanyContextDraftResponse,
} from "@/features/auth/signup-company-draft";
import {
  modalPanelClassName,
  modalPrimaryPillButtonClassName,
  modalSecondaryPillButtonClassName,
  modalSubtleTextClassName,
} from "@/components/ui/overlay/modal-styles";
import {
  createPersona,
  getPersonas,
  getProfileSummary,
} from "@/features/profile/service";
import type { PersonaCreateRequest } from "@/features/profile/types";

const initialPreviewProfile: SignupProfile = {
  aiAnswer: "",
  explanationLevel: "GENERAL",
  job: "",
  interests: [],
  careerStatus: "",
  roleCategoryCodes: [],
  industryCategoryCodes: [],
  interestTopicCodes: [],
  assetTopicCodes: [],
  perspectiveType: null,
  personaName: "",
  companyName: "",
  companyContext: "",
  companyKeywords: {
    industries: [],
    businessModel: [],
    customers: [],
    sensitiveIssues: [],
    businessRisks: [],
    opportunities: [],
  },
};

const buildPersonaCreateRequest = (
  profile: SignupProfile,
): PersonaCreateRequest => {
  const onboarding = buildSignupOnboardingPayload(profile);

  return {
    name: onboarding.personaName,
    perspectiveType: onboarding.perspectiveType,
    explanationLevel: onboarding.userProfile.explanationLevel,
    personProfile:
      onboarding.perspectiveType === "PERSON"
        ? {
            careerStatus: onboarding.userProfile.careerStatus ?? "OTHER",
          }
        : null,
    companyProfile:
      onboarding.perspectiveType === "COMPANY"
        ? {
            companyContext: onboarding.companyProfile?.companyContext ?? "",
            keywords: onboarding.companyProfile?.keywords,
          }
        : null,
    jobCategories: onboarding.jobCategories,
    interestTopics: onboarding.interestTopics,
    assetTopics: onboarding.assetTopics,
  };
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
};

type UserSummary = {
  userRole: UserRole;
  providerEmail: string | null;
  providerNickname: string | null;
};

type SelectedOptionResponse = {
  code: string;
  label: string;
};

type OnboardingResponse = {
  userProfile: {
    careerStatus: string;
    explanationLevel: SignupProfile["explanationLevel"];
  } | null;
  jobCategories: {
    roles: SelectedOptionResponse[];
    industries: SelectedOptionResponse[];
  } | null;
  interestTopics: SelectedOptionResponse[];
  assetTopics: SelectedOptionResponse[];
  perspectiveType?: PersonaPerspectiveType | null;
  name?: string | null;
  companyProfile?: {
    companyContext: string;
    contextHash?: string | null;
    keywords?: {
      industries: SelectedOptionResponse[];
      businessModels: SelectedOptionResponse[];
      customers: SelectedOptionResponse[];
      sensitiveIssues: SelectedOptionResponse[];
      risks: SelectedOptionResponse[];
      opportunities: SelectedOptionResponse[];
    } | null;
  } | null;
};

const toCodes = (options?: SelectedOptionResponse[]) =>
  options?.map((option) => option.code).filter(Boolean) ?? [];

const toLabels = (options?: SelectedOptionResponse[]) =>
  options?.map((option) => option.label).filter(Boolean) ?? [];

const SOCIAL_PROVIDER_SET = new Set<SocialProvider>([
  "google",
  "kakao",
  "naver",
]);

const SOCIAL_PROVIDER_LABEL: Record<SocialProvider, string> = {
  google: "구글",
  kakao: "카카오",
  naver: "네이버",
};

function isSocialProvider(value: unknown): value is SocialProvider {
  return (
    typeof value === "string" &&
    SOCIAL_PROVIDER_SET.has(value as SocialProvider)
  );
}

function isSocialLinkConfirmState(
  value: unknown,
): value is SocialLinkConfirmState {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<SocialLinkConfirmState>;
  return (
    typeof candidate.sourceUserId === "string" &&
    candidate.sourceUserId.length > 0 &&
    typeof candidate.targetUserId === "string" &&
    candidate.targetUserId.length > 0 &&
    isSocialProvider(candidate.sourceProvider) &&
    isSocialProvider(candidate.targetProvider) &&
    (candidate.linkError === undefined ||
      candidate.linkError === "target_not_existing")
  );
}

const toSignupProfile = (onboarding: OnboardingResponse): SignupProfile => {
  const careerStatus = onboarding.userProfile?.careerStatus ?? "";

  return {
    ...initialPreviewProfile,
    perspectiveType: onboarding.perspectiveType ?? "PERSON",
    personaName: onboarding.name ?? "",
    companyName:
      onboarding.perspectiveType === "COMPANY" ? (onboarding.name ?? "") : "",
    companyContext: onboarding.companyProfile?.companyContext ?? "",
    companyKeywords: {
      industries: toLabels(onboarding.companyProfile?.keywords?.industries),
      businessModel: toLabels(
        onboarding.companyProfile?.keywords?.businessModels,
      ),
      customers: toLabels(onboarding.companyProfile?.keywords?.customers),
      sensitiveIssues: toLabels(
        onboarding.companyProfile?.keywords?.sensitiveIssues,
      ),
      businessRisks: toLabels(onboarding.companyProfile?.keywords?.risks),
      opportunities: toLabels(
        onboarding.companyProfile?.keywords?.opportunities,
      ),
    },
    careerStatus,
    explanationLevel: onboarding.userProfile?.explanationLevel ?? "GENERAL",
    job:
      CAREER_STATUS_OPTIONS.find((option) => option.code === careerStatus)
        ?.label ?? "",
    roleCategoryCodes: toCodes(onboarding.jobCategories?.roles),
    industryCategoryCodes: toCodes(onboarding.jobCategories?.industries),
    interestTopicCodes: toCodes(onboarding.interestTopics),
    assetTopicCodes: toCodes(onboarding.assetTopics),
  };
};

type OnboardingPreviewExperienceProps = {
  mode?: "page" | "modal";
  initialView?: OnboardingModalView;
  onRequestClose?: () => void;
};

type SignupPersonaStage =
  | "perspective"
  | "person-name"
  | "company-name"
  | "company-draft"
  | "survey";

const PERSONA_NAME_MAX_LENGTH = 40;
const COMPANY_NAME_MAX_LENGTH = 60;
const COMPANY_CONTEXT_MIN_LENGTH = 20;

function normalizePersonaDisplayName(value: string) {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

const extractedContextLabels: Record<
  keyof CompanyContextDraftResponse["extractedContext"],
  string
> = {
  industries: "산업",
  businessModel: "사업 모델",
  customers: "고객",
  sensitiveIssues: "민감 이슈",
  businessRisks: "리스크",
  opportunities: "기회",
};

function OnboardingGlassPanel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative w-[min(92vw,45rem)] overflow-hidden rounded-[18px] border border-cyan-50/62 bg-cyan-50/[0.12] p-6 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_0_34px_rgba(186,230,253,0.2)] backdrop-blur-xl",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-[18px] opacity-85 shadow-[inset_0_0_32px_rgba(186,230,253,0.1),0_0_28px_rgba(186,230,253,0.18)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-90"
        style={{
          backgroundImage:
            "linear-gradient(180deg, rgba(224,242,254,0.12), rgba(186,230,253,0.035) 44%, rgba(8,47,73,0.1) 100%), radial-gradient(circle at 16% 10%, rgba(255,255,255,0.16), transparent 32%), radial-gradient(circle at 72% 34%, rgba(125,211,252,0.1), transparent 38%)",
        }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

function PersonaTypeStep({
  onSelect,
  onExit,
}: {
  onSelect: (type: PersonaPerspectiveType) => void;
  onExit: () => void;
}) {
  return (
    <OnboardingGlassPanel>
      <div className="mb-5">
        <p className="text-sm font-semibold text-cyan-50/62">
          처음 사용할 관점을 선택해주세요.
        </p>
        <h2 className="mt-1 text-3xl font-black text-white">
          어떤 관점으로 지구본을 볼까요?
        </h2>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onSelect("PERSON")}
          className="rounded-2xl border border-cyan-100/28 bg-white/[0.055] p-5 text-left transition hover:border-cyan-100/64 hover:bg-cyan-100/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-100/50"
        >
          <UserRound className="mb-4 size-7 text-cyan-50" />
          <p className="text-xl font-bold">개인 관점</p>
          <p className="mt-2 text-sm leading-relaxed text-cyan-50/62">
            나의 상황, 직무, 관심 이슈를 골라 개인 맞춤 요약을 시작합니다.
          </p>
        </button>
        <button
          type="button"
          onClick={() => onSelect("COMPANY")}
          className="rounded-2xl border border-cyan-100/28 bg-white/[0.055] p-5 text-left transition hover:border-cyan-100/64 hover:bg-cyan-100/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-100/50"
        >
          <Building2 className="mb-4 size-7 text-cyan-50" />
          <p className="text-xl font-bold">기업 관점</p>
          <p className="mt-2 text-sm leading-relaxed text-cyan-50/62">
            회사명을 기반으로 기업 설명과 주요 키워드 초안을 먼저 만듭니다.
          </p>
        </button>
      </div>
      <div className="mt-5 flex justify-start">
        <button
          type="button"
          onClick={onExit}
          className="rounded-full border border-cyan-100/28 px-4 py-2 text-sm font-semibold text-cyan-50/72 transition hover:bg-white/[0.06] hover:text-white"
        >
          나가기
        </button>
      </div>
    </OnboardingGlassPanel>
  );
}

function PersonaNameStep({
  value,
  error,
  checking,
  onChange,
  onPrev,
  onNext,
}: {
  value: string;
  error: string | null;
  checking: boolean;
  onChange: (value: string) => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  const trimmed = value.trim();
  const invalid =
    trimmed.length === 0 || trimmed.length > PERSONA_NAME_MAX_LENGTH;

  return (
    <OnboardingGlassPanel>
      <p className="text-sm font-semibold text-cyan-50/62">개인 관점</p>
      <h2 className="mt-1 text-3xl font-black text-white">
        어떻게 불러드릴까요?
      </h2>
      <label className="mt-6 block">
        <span className="text-sm font-bold text-cyan-50/80">
          이름 또는 닉네임
        </span>
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          maxLength={PERSONA_NAME_MAX_LENGTH + 1}
          placeholder="예: 김싸피, 서미영"
          className={cn(
            "mt-2 h-12 w-full rounded-2xl border bg-slate-950/42 px-4 text-base font-semibold text-white outline-none placeholder:text-cyan-50/30 focus:border-cyan-100/70",
            error ? "border-rose-300/70" : "border-cyan-100/28",
          )}
        />
      </label>
      <p
        className={cn(
          "mt-2 text-sm",
          error ? "text-rose-100" : "text-cyan-50/54",
        )}
      >
        {error ??
          (trimmed.length > PERSONA_NAME_MAX_LENGTH
          ? `${PERSONA_NAME_MAX_LENGTH}자 이내로 입력해주세요.`
          : "이 이름은 프로필 목록과 맞춤 요약 기준에 표시됩니다.")}
      </p>
      <div className="mt-6 flex justify-between gap-3">
        <button
          type="button"
          onClick={onPrev}
          className="rounded-full border border-cyan-100/28 px-4 py-2 text-sm font-semibold text-cyan-50/72 transition hover:bg-white/[0.06] hover:text-white"
        >
          이전
        </button>
        <button
          type="button"
          disabled={invalid || checking}
          onClick={onNext}
          className="rounded-full border border-cyan-50/72 bg-cyan-100/[0.18] px-5 py-2 text-sm font-bold text-cyan-50 transition hover:bg-cyan-100/[0.25] disabled:pointer-events-none disabled:opacity-40"
        >
          {checking ? "확인 중..." : "다음"}
        </button>
      </div>
    </OnboardingGlassPanel>
  );
}

function CompanyNameStep({
  value,
  loading,
  error,
  onChange,
  onPrev,
  onGenerate,
}: {
  value: string;
  loading: boolean;
  error: string | null;
  onChange: (value: string) => void;
  onPrev: () => void;
  onGenerate: () => void;
}) {
  const trimmed = value.trim();
  const invalid =
    trimmed.length === 0 || trimmed.length > COMPANY_NAME_MAX_LENGTH || loading;

  return (
    <OnboardingGlassPanel>
      <p className="text-sm font-semibold text-cyan-50/62">기업 관점</p>
      <h2 className="mt-1 text-3xl font-black text-white">
        회사명을 알려주세요.
      </h2>
      <label className="mt-6 block">
        <span className="text-sm font-bold text-cyan-50/80">회사명</span>
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (!invalid) {
              onGenerate();
            }
          }}
          maxLength={COMPANY_NAME_MAX_LENGTH + 1}
          placeholder="회사명을 입력해주세요"
          disabled={loading}
          className="mt-2 h-12 w-full rounded-2xl border border-cyan-100/28 bg-slate-950/42 px-4 text-base font-semibold text-white outline-none placeholder:text-cyan-50/30 focus:border-cyan-100/70 disabled:opacity-55"
        />
      </label>
      {loading ? (
        <div className="mt-5 flex items-center gap-3 rounded-2xl border border-cyan-100/24 bg-cyan-100/[0.08] px-4 py-3 text-sm font-semibold text-cyan-50">
          <LoaderCircle className="size-4 animate-spin" />
          회사에 맞는 키워드를 찾고 있습니다.
        </div>
      ) : null}
      {error ? (
        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-rose-300/25 bg-rose-300/10 px-4 py-3 text-sm text-rose-100">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}
      <div className="mt-6 flex justify-between gap-3">
        <button
          type="button"
          onClick={onPrev}
          disabled={loading}
          className="rounded-full border border-cyan-100/28 px-4 py-2 text-sm font-semibold text-cyan-50/72 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
        >
          이전
        </button>
        <button
          type="button"
          disabled={invalid}
          onClick={onGenerate}
          className="inline-flex items-center gap-2 rounded-full border border-cyan-50/72 bg-cyan-100/[0.18] px-5 py-2 text-sm font-bold text-cyan-50 transition hover:bg-cyan-100/[0.25] disabled:pointer-events-none disabled:opacity-40"
        >
          {loading ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <Search className="size-4" />
          )}
          키워드 찾기
        </button>
      </div>
    </OnboardingGlassPanel>
  );
}

function CompanyKeywordGroups({
  keywords,
}: {
  keywords: CompanyExtractedContext;
}) {
  const contextEntries = Object.entries(keywords) as [
    keyof CompanyExtractedContext,
    string[],
  ][];

  if (!contextEntries.some(([, values]) => values.length > 0)) {
    return (
      <div className="rounded-2xl border border-cyan-100/18 bg-white/[0.04] px-4 py-5 text-sm font-semibold text-cyan-50/54">
        아직 매핑된 키워드가 없습니다.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {contextEntries.map(([key, values]) =>
        values.length > 0 ? (
          <div key={key} className="flex flex-wrap items-center gap-2">
            <span className="w-20 text-xs font-bold text-cyan-50/54">
              {extractedContextLabels[key]}
            </span>
            {values.map((value) => (
              <span
                key={`${key}-${value}`}
                className="rounded-full border border-cyan-100/28 bg-cyan-100/[0.09] px-3 py-1 text-xs font-semibold text-cyan-50"
              >
                {value}
              </span>
            ))}
          </div>
        ) : null,
      )}
    </div>
  );
}

function CompanyDraftStep({
  companyName,
  context,
  explanationLevel,
  draft,
  error,
  isCompleting,
  onContextChange,
  onKeywordsChange,
  onExplanationLevelChange,
  onRetry,
  onPrev,
  onComplete,
}: {
  companyName: string;
  context: string;
  explanationLevel: SignupProfile["explanationLevel"];
  draft: CompanyContextDraftResponse | null;
  error: string | null;
  isCompleting: boolean;
  onContextChange: (value: string) => void;
  onKeywordsChange: (value: CompanyExtractedContext) => void;
  onExplanationLevelChange: (value: string) => void;
  onRetry: () => void;
  onPrev: () => void;
  onComplete: () => void;
}) {
  const [manualMode, setManualMode] = useState(false);
  const searchKeywords = draft?.extractedContext ?? null;
  const manualKeywords = useMemo(
    () => mapCompanyFeatureTextToKeywords(context),
    [context],
  );
  const mustUseManual = !draft;
  const isManual = manualMode || mustUseManual;
  const keywords = useMemo(
    () => normalizeCompanyExtractedContext(
      isManual || !hasCompanyKeywords(searchKeywords)
        ? manualKeywords
        : (searchKeywords ?? manualKeywords),
    ),
    [isManual, manualKeywords, searchKeywords],
  );
  const canComplete =
    companyName.trim().length > 0 &&
    explanationLevel.trim().length > 0 &&
    (!isManual || context.trim().length >= COMPANY_CONTEXT_MIN_LENGTH);
  const hasSources = Boolean(draft?.sources.length);
  const keywordSignature = JSON.stringify(keywords);

  useEffect(() => {
    onKeywordsChange(keywords);
  }, [keywordSignature, keywords, onKeywordsChange]);

  return (
    <OnboardingGlassPanel className="h-[min(78vh,46rem)] max-h-[calc(100vh-8rem)] overflow-y-auto [scrollbar-width:thin]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-white">
            {companyName} 기업 관점
          </h2>
          <p className="mt-2 text-base font-semibold text-cyan-50/70">
            {isManual
              ? "입력한 회사 특징만 기준으로 키워드를 매핑합니다."
              : "회사명 검색 결과를 기준으로 키워드를 자동 매핑했습니다."}
          </p>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 rounded-full border border-cyan-100/28 px-3 py-2 text-sm font-semibold text-cyan-50/72 transition hover:bg-white/[0.06] hover:text-white"
        >
          <RefreshCcw className="size-4" />
          다시 검색
        </button>
      </div>

      {error ? (
        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-amber-200/25 bg-amber-200/10 px-4 py-3 text-sm text-amber-50">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>
            회사명 검색에 실패했습니다. 직접 회사 특징을 입력하면 키워드를
            매핑할 수 있습니다. {error}
          </span>
        </div>
      ) : null}

      <section className="mt-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-bold text-cyan-50/80">매핑 키워드</p>
          {draft ? (
            <button
              type="button"
              onClick={() => setManualMode((current) => !current)}
              className="rounded-full border border-cyan-100/28 px-3 py-1.5 text-xs font-bold text-cyan-50/72 transition hover:bg-white/[0.06] hover:text-white"
            >
              {isManual ? "검색 결과 다시 보기" : "정보와 다른가요?"}
            </button>
          ) : null}
        </div>
        <CompanyKeywordGroups keywords={keywords} />
      </section>

      {isManual ? (
        <label className="mt-5 block">
          <span className="text-sm font-bold text-cyan-50/80">회사 특징</span>
          <textarea
            value={context}
            onChange={(event) => onContextChange(event.target.value)}
            rows={7}
            placeholder="주요 사업, 고객군, 기술, 리스크, 성장 기회를 자유롭게 적어주세요."
            className="mt-2 w-full resize-none rounded-2xl border border-cyan-100/28 bg-slate-950/42 px-4 py-3 text-sm leading-relaxed text-white outline-none placeholder:text-cyan-50/30 focus:border-cyan-100/70"
          />
          <span className="mt-2 block text-xs font-semibold text-cyan-50/50">
            입력하는 동안 키워드가 자동으로 다시 매핑됩니다.
          </span>
        </label>
      ) : null}

      <section className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-100/18 bg-white/[0.045] px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-cyan-50/80">설명 방식</p>
          <p className="mt-0.5 text-xs font-semibold text-cyan-50/54">
            이슈를 어떤 톤으로 볼까요?
          </p>
        </div>
        <ExplanationLevelToggle
          value={explanationLevel}
          onChange={onExplanationLevelChange}
        />
      </section>

      {hasSources ? (
        <div className="mt-5 space-y-2">
          <p className="text-sm font-bold text-cyan-50/80">검색 출처</p>
          {draft?.sources.map((source) => (
            <a
              key={`${source.title}-${source.url}`}
              href={source.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between gap-3 rounded-2xl border border-cyan-100/18 bg-white/[0.045] px-4 py-3 text-sm text-cyan-50/72 transition hover:border-cyan-100/38 hover:text-white"
            >
              <span className="min-w-0 truncate">{source.title}</span>
              <ExternalLink className="size-4 shrink-0" />
            </a>
          ))}
        </div>
      ) : null}

      <div className="mt-6 flex justify-between gap-3">
        <button
          type="button"
          onClick={onPrev}
          disabled={isCompleting}
          className="rounded-full border border-cyan-100/28 px-4 py-2 text-sm font-semibold text-cyan-50/72 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
        >
          이전
        </button>
        <button
          type="button"
          disabled={!canComplete || isCompleting}
          onClick={onComplete}
          className="inline-flex items-center gap-2 rounded-full border border-cyan-50/72 bg-cyan-100/[0.18] px-5 py-2 text-sm font-bold text-cyan-50 transition hover:bg-cyan-100/[0.25] disabled:pointer-events-none disabled:opacity-40"
        >
          {isCompleting ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : null}
          저장 후 시작
        </button>
      </div>
    </OnboardingGlassPanel>
  );
}

export function OnboardingPreviewExperience({
  mode = "page",
  initialView = "survey",
  onRequestClose,
}: OnboardingPreviewExperienceProps = {}) {
  const router = useRouter();
  const authStatus = useAuthStore((state) => state.authStatus);
  const linkedProvider = useAuthStore((state) => state.linkedProvider);
  const userDisplayName = useAuthStore((state) => state.userDisplayName);
  const login = useAuthStore((state) => state.login);
  const startSignup = useAuthStore((state) => state.startSignup);
  const signupStep = useAuthStore((state) => state.signupStep);
  const activeModal = useUiStore((state) => state.activeModal);
  const openSignupStepModal = useUiStore((state) => state.openSignupStepModal);
  const closeModal = useUiStore((state) => state.closeModal);
  const [step, setStep] = useState<OnboardingStep>(1);
  const [profile, setProfile] = useState<SignupProfile>(initialPreviewProfile);
  const [signupPersonaStage, setSignupPersonaStage] =
    useState<SignupPersonaStage>("perspective");
  const [companyDraft, setCompanyDraft] =
    useState<CompanyContextDraftResponse | null>(null);
  const [companyDraftError, setCompanyDraftError] = useState<string | null>(
    null,
  );
  const [isGeneratingCompanyDraft, setIsGeneratingCompanyDraft] =
    useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [isCheckingPersonaName, setIsCheckingPersonaName] = useState(false);
  const [personaNameError, setPersonaNameError] = useState<string | null>(null);
  const [isLoadingOnboarding, setIsLoadingOnboarding] = useState(false);
  const [memberDisplayName, setMemberDisplayName] = useState<string | null>(
    null,
  );
  const [linkConfirmState, setLinkConfirmState] =
    useState<SocialLinkConfirmState | null>(null);
  const [linkSummary, setLinkSummary] = useState<UserSummary | null>(null);
  const [isLoadingLinkSummary, setIsLoadingLinkSummary] = useState(false);
  const [isConfirmingLink, setIsConfirmingLink] = useState(false);
  const [linkErrorMessage, setLinkErrorMessage] = useState<string | null>(null);
  const isSignupModalOpen = isSignupModalActive(activeModal);
  const isSignupPending = authStatus === "social_authed_new";
  const isProfileCreateFlow =
    mode === "modal" &&
    authStatus === "member" &&
    !isSignupPending &&
    initialView === "profile-create";
  const usesPersonaCreationFlow = isSignupPending || isProfileCreateFlow;
  const defaultPersonPersonaName =
    (isSignupPending ? userDisplayName : memberDisplayName)?.trim() ?? "";

  const goMain = (navigation: "push" | "replace" = "push") => {
    if (onRequestClose) {
      onRequestClose();
      return;
    }

    if (navigation === "replace") {
      router.replace("/main");
      return;
    }

    router.push("/main");
  };

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(
        SOCIAL_LINK_CONFIRM_STORAGE_KEY,
      );
      if (!raw) return;

      const parsed = JSON.parse(raw) as unknown;
      if (!isSocialLinkConfirmState(parsed)) {
        window.sessionStorage.removeItem(SOCIAL_LINK_CONFIRM_STORAGE_KEY);
        return;
      }

      startSignup({
        userId: parsed.sourceUserId,
        provider: parsed.sourceProvider,
      });
      setLinkConfirmState(parsed);
    } catch {
      window.sessionStorage.removeItem(SOCIAL_LINK_CONFIRM_STORAGE_KEY);
    }
  }, [startSignup]);

  useEffect(() => {
    if (!linkConfirmState || linkConfirmState.linkError) {
      setLinkSummary(null);
      return;
    }

    let ignore = false;

    const loadLinkSummary = async () => {
      setIsLoadingLinkSummary(true);
      setLinkErrorMessage(null);
      try {
        const query = `?provider=${encodeURIComponent(
          linkConfirmState.targetProvider,
        )}`;
        const response = await fetch(
          `${API_BASE_URL}/api/auth/users/${linkConfirmState.targetUserId}/summary${query}`,
          {
            method: "GET",
            cache: "no-store",
            credentials: "include",
          },
        );

        const payload = (await response.json()) as ApiResponse<UserSummary>;
        if (!response.ok || !payload.success || !payload.data) {
          throw new Error(
            payload.error?.message ?? "계정 정보를 불러오지 못했습니다.",
          );
        }

        if (!ignore) {
          setLinkSummary(payload.data);
        }
      } catch (error) {
        if (!ignore) {
          setLinkErrorMessage(
            error instanceof Error
              ? error.message
              : "계정 정보를 불러오지 못했습니다.",
          );
        }
      } finally {
        if (!ignore) {
          setIsLoadingLinkSummary(false);
        }
      }
    };

    void loadLinkSummary();

    return () => {
      ignore = true;
    };
  }, [linkConfirmState]);

  useEffect(() => {
    if (authStatus !== "member") {
      return;
    }

    let ignore = false;

    const loadOnboarding = async () => {
      setIsLoadingOnboarding(true);
      try {
        const response = await fetch(`${API_BASE_URL}/api/auth/me/onboarding`, {
          method: "GET",
          credentials: "include",
          headers: {
            Accept: "application/json",
          },
        });

        if (response.status === 404) {
          return;
        }

        const payload =
          (await response.json()) as ApiResponse<OnboardingResponse>;
        if (!response.ok || !payload.success || !payload.data) {
          throw new Error(
            payload.error?.message ?? "온보딩 정보를 불러오지 못했습니다.",
          );
        }

        if (!ignore) {
          setProfile(toSignupProfile(payload.data));
        }
      } catch (error) {
        if (!ignore) {
          toast({
            title: "온보딩 불러오기 실패",
            description:
              error instanceof Error
                ? error.message
                : "온보딩 정보를 불러오지 못했습니다.",
          });
        }
      } finally {
        if (!ignore) {
          setIsLoadingOnboarding(false);
        }
      }
    };

    void loadOnboarding();

    return () => {
      ignore = true;
    };
  }, [authStatus]);

  useEffect(() => {
    if (!isProfileCreateFlow) {
      setMemberDisplayName(null);
      return;
    }

    let ignore = false;

    const loadMemberDisplayName = async () => {
      try {
        const summary = await getProfileSummary();
        const nickname =
          summary.socialAccounts
            .find((account) => account.linked && account.providerNickname)
            ?.providerNickname?.trim() ?? null;
        if (!ignore) {
          setMemberDisplayName(nickname);
        }
      } catch {
        if (!ignore) {
          setMemberDisplayName(null);
        }
      }
    };

    void loadMemberDisplayName();

    return () => {
      ignore = true;
    };
  }, [isProfileCreateFlow]);

  const resetPersonaCreationFlow = () => {
    setProfile(initialPreviewProfile);
    setStep(1);
    setSignupPersonaStage("perspective");
    setCompanyDraft(null);
    setCompanyDraftError(null);
    setPersonaNameError(null);
    setIsCheckingPersonaName(false);
    setIsGeneratingCompanyDraft(false);
  };

  const cancelProfileCreation = () => {
    resetPersonaCreationFlow();
    goMain();
  };

  const canComplete =
    profile.perspectiveType === "COMPANY"
      ? profile.companyName.trim().length > 0 &&
        profile.companyContext.trim().length >= COMPANY_CONTEXT_MIN_LENGTH
      : profile.interestTopicCodes.length > 0 &&
        profile.careerStatus.trim().length > 0 &&
        profile.roleCategoryCodes.length > 0 &&
        profile.explanationLevel.trim().length > 0 &&
        (!usesPersonaCreationFlow || profile.personaName.trim().length > 0);

  const canMoveNext =
    (step === 1 && profile.careerStatus.trim().length > 0) ||
    (step === 2 && profile.roleCategoryCodes.length > 0) ||
    (step === 3 &&
      profile.interestTopicCodes.length > 0 &&
      profile.explanationLevel.trim().length > 0);

  const handleGenerateCompanyDraft = async (
    options?: { forceRefresh?: boolean },
  ) => {
    const companyName = profile.companyName.trim();
    if (!companyName || isGeneratingCompanyDraft) return;

    setIsGeneratingCompanyDraft(true);
    setCompanyDraftError(null);
    try {
      const draft = await (
        isProfileCreateFlow
          ? createCompanyContextDraft
          : createSignupCompanyContextDraft
      )({ companyName }, options);
      setCompanyDraft(draft);
      setProfile((currentProfile) => ({
        ...currentProfile,
        perspectiveType: "COMPANY",
        personaName: draft.companyName?.trim() || companyName,
        companyName: draft.companyName?.trim() || companyName,
        companyContext: draft.companyContext ?? "",
        companyKeywords: draft.extractedContext,
      }));
      setSignupPersonaStage("company-draft");
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "기업 초안 생성에 실패했습니다.";
      setCompanyDraft(null);
      setCompanyDraftError(message);
      setProfile((currentProfile) => ({
        ...currentProfile,
        perspectiveType: "COMPANY",
        personaName: companyName,
        companyContext: currentProfile.companyContext || "",
      }));
      setSignupPersonaStage("company-draft");
    } finally {
      setIsGeneratingCompanyDraft(false);
    }
  };

  const handlePersonaNameNext = async () => {
    const normalizedName = normalizePersonaDisplayName(profile.personaName);
    setPersonaNameError(null);
    if (!isProfileCreateFlow) {
      setSignupPersonaStage("survey");
      return;
    }

    setIsCheckingPersonaName(true);
    try {
      const personas = await getPersonas();
      const duplicated = personas.some(
        (persona) => normalizePersonaDisplayName(persona.name) === normalizedName,
      );
      if (duplicated) {
        setPersonaNameError("이미 사용 중인 프로필 이름입니다.");
        return;
      }
      setSignupPersonaStage("survey");
    } catch {
      setPersonaNameError("프로필 이름을 확인하지 못했습니다. 잠시 후 다시 시도해주세요.");
    } finally {
      setIsCheckingPersonaName(false);
    }
  };

  const handleComplete = async () => {
    setIsCompleting(true);
    try {
      if (isProfileCreateFlow) {
        await createPersona(buildPersonaCreateRequest(profile));
        toast({
          title: "프로필 추가 완료",
          description: "새 프로필이 목록에 추가됐어요.",
        });
        cancelProfileCreation();
        return;
      }

      const onboarding = buildSignupOnboardingPayload(profile);
      const response = await fetch(
        isSignupPending
          ? `${API_BASE_URL}/api/auth/social/signup/complete`
          : `${API_BASE_URL}/api/auth/me/onboarding`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(
            isSignupPending
              ? {
                  linkedProvider,
                  onboarding,
                }
              : onboarding,
          ),
        },
      );

      const payload = (await response.json()) as ApiResponse<
        SocialSignupCompleteResult | unknown
      >;
      if (!response.ok || !payload.success) {
        throw new Error(
          payload.error?.message ?? "온보딩 저장에 실패했습니다.",
        );
      }

      if (isSignupPending) {
        const signupResult = payload.data as SocialSignupCompleteResult | null;
        if (!signupResult) {
          throw new Error("회원가입 완료 응답이 올바르지 않습니다.");
        }
        login({
          userId: signupResult.userId,
          userRole: signupResult.userRole,
        });
      }

      toast({
        title: isSignupPending ? "회원가입 완료" : "온보딩 저장 완료",
        description: "맞춤 이슈 요약에 반영됩니다.",
      });
      goMain();
    } catch (error) {
      toast({
        title: isProfileCreateFlow ? "프로필 추가 실패" : "온보딩 저장 실패",
        description:
          error instanceof Error
            ? error.message
            : isProfileCreateFlow
              ? "프로필을 추가하지 못했습니다."
              : "온보딩 저장에 실패했습니다.",
      });
    } finally {
      setIsCompleting(false);
    }
  };

  const handleCompanyKeywordsChange = useCallback(
    (companyKeywords: CompanyExtractedContext) => {
      setProfile((currentProfile) => ({
        ...currentProfile,
        companyKeywords,
      }));
    },
    [],
  );

  const handleExit = () => {
    setProfile(initialPreviewProfile);
    setStep(1);
    setSignupPersonaStage("perspective");
    setCompanyDraft(null);
    setCompanyDraftError(null);
    goMain();
  };

  const clearLinkConfirmSession = () => {
    window.sessionStorage.removeItem(SOCIAL_LINK_CONFIRM_STORAGE_KEY);
    window.sessionStorage.removeItem(SOCIAL_LINK_INTENT_STORAGE_KEY);
  };

  const handleBackToLinkChoices = () => {
    if (!linkConfirmState) return;

    startSignup({
      userId: linkConfirmState.sourceUserId,
      provider: linkConfirmState.sourceProvider,
    });
    clearLinkConfirmSession();
    setLinkConfirmState(null);
    setLinkSummary(null);
    setLinkErrorMessage(null);
    openSignupStepModal(1);
  };

  const handleContinueOriginalSignup = () => {
    clearLinkConfirmSession();
    setLinkConfirmState(null);
    setLinkSummary(null);
    setLinkErrorMessage(null);
  };

  const handleConfirmLink = async () => {
    if (!linkConfirmState) return;

    setIsConfirmingLink(true);
    setLinkErrorMessage(null);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/auth/social/link/confirm`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            sourceUserId: linkConfirmState.sourceUserId,
            sourceProvider: linkConfirmState.sourceProvider,
            targetUserId: linkConfirmState.targetUserId,
          }),
        },
      );

      const payload = (await response.json()) as ApiResponse<{
        userId: string;
        userRole: UserRole;
      }>;

      if (!response.ok || !payload.success || !payload.data) {
        throw new Error(payload.error?.message ?? "계정 연동에 실패했습니다.");
      }

      login({
        userId: payload.data.userId,
        userRole: payload.data.userRole,
      });
      clearLinkConfirmSession();
      setLinkConfirmState(null);
      toast({
        title: "계정 연동 완료",
        description: "기존 계정으로 로그인되었습니다.",
      });
      goMain("replace");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "계정 연동에 실패했습니다.";
      setLinkErrorMessage(message);
      toast({
        title: "계정 연동 실패",
        description: message,
      });
    } finally {
      setIsConfirmingLink(false);
    }
  };

  const providerEmail = linkSummary?.providerEmail?.trim() || null;
  const providerNickname = linkSummary?.providerNickname?.trim() || null;
  const targetProviderLabel = linkConfirmState
    ? SOCIAL_PROVIDER_LABEL[linkConfirmState.targetProvider]
    : "";

  const onboardingBody =
    usesPersonaCreationFlow && signupPersonaStage !== "survey" ? (
      <>
        {signupPersonaStage === "perspective" ? (
          <PersonaTypeStep
            onSelect={(type) => {
              setProfile((currentProfile) => ({
                ...currentProfile,
                perspectiveType: type,
                personaName:
                  type === "PERSON"
                    ? currentProfile.personaName || defaultPersonPersonaName
                    : "",
                companyName:
                  type === "COMPANY" ? currentProfile.companyName : "",
                companyContext:
                  type === "COMPANY" ? currentProfile.companyContext : "",
                companyKeywords:
                  type === "COMPANY"
                    ? currentProfile.companyKeywords
                    : initialPreviewProfile.companyKeywords,
              }));
              setCompanyDraft(null);
              setCompanyDraftError(null);
              setSignupPersonaStage(
                type === "PERSON" ? "person-name" : "company-name",
              );
            }}
            onExit={isProfileCreateFlow ? cancelProfileCreation : handleExit}
          />
        ) : null}
        {signupPersonaStage === "person-name" ? (
          <PersonaNameStep
            value={profile.personaName}
            error={personaNameError}
            checking={isCheckingPersonaName}
            onChange={(personaName) => {
              setPersonaNameError(null);
              setProfile((currentProfile) => ({
                ...currentProfile,
                perspectiveType: "PERSON",
                personaName,
              }));
            }}
            onPrev={() => setSignupPersonaStage("perspective")}
            onNext={() => void handlePersonaNameNext()}
          />
        ) : null}
        {signupPersonaStage === "company-name" ? (
          <CompanyNameStep
            value={profile.companyName}
            loading={isGeneratingCompanyDraft}
            error={companyDraftError}
            onChange={(companyName) =>
              setProfile((currentProfile) => ({
                ...currentProfile,
                perspectiveType: "COMPANY",
                companyName,
                personaName: currentProfile.personaName || companyName,
              }))
            }
            onPrev={() => setSignupPersonaStage("perspective")}
            onGenerate={() => void handleGenerateCompanyDraft()}
          />
        ) : null}
        {signupPersonaStage === "company-draft" ? (
          <CompanyDraftStep
            companyName={profile.companyName}
            context={profile.companyContext}
            explanationLevel={profile.explanationLevel}
            draft={companyDraft}
            error={companyDraftError}
            isCompleting={isCompleting}
            onContextChange={(companyContext) =>
              setProfile((currentProfile) => ({
                ...currentProfile,
                companyContext,
              }))
            }
            onKeywordsChange={handleCompanyKeywordsChange}
            onExplanationLevelChange={(explanationLevel) =>
              setProfile((currentProfile) => ({
                ...currentProfile,
                explanationLevel:
                  explanationLevel as SignupProfile["explanationLevel"],
              }))
            }
            onRetry={() => {
              setSignupPersonaStage("company-name");
              void handleGenerateCompanyDraft({ forceRefresh: true });
            }}
            onPrev={() => setSignupPersonaStage("company-name")}
            onComplete={handleComplete}
          />
        ) : null}
      </>
    ) : (
      <OnboardingSurvey
        profile={profile}
        step={step}
        isCompleting={isCompleting || isLoadingOnboarding}
        linkedProviderLabel="테스트"
        variant="hud"
        canMoveNext={canMoveNext}
        canComplete={canComplete}
        onUpdateProfile={(payload) =>
          setProfile((currentProfile) => ({
            ...currentProfile,
            ...payload,
            perspectiveType: currentProfile.perspectiveType ?? "PERSON",
          }))
        }
        onPrev={() =>
          setStep(
            (currentStep) => Math.max(1, currentStep - 1) as OnboardingStep,
          )
        }
        onNext={() => {
          if (!canMoveNext) return;
          setStep(
            (currentStep) => Math.min(3, currentStep + 1) as OnboardingStep,
          );
        }}
        onComplete={handleComplete}
        onExit={
          usesPersonaCreationFlow
            ? () => {
                setSignupPersonaStage("person-name");
                setStep(1);
              }
            : handleExit
        }
      />
    );

  const content = (
    <>
      <OnboardingCockpitFrame>
        {isSignupModalOpen ? null : onboardingBody}
      </OnboardingCockpitFrame>
      <SignupModal
        open={isSignupModalOpen}
        onOpenChange={(open) =>
          open ? openSignupStepModal(signupStep) : closeModal()
        }
      />
      <Dialog
        open={Boolean(linkConfirmState)}
        onOpenChange={(open) => {
          if (!open) handleBackToLinkChoices();
        }}
      >
        <DialogContent
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => event.preventDefault()}
          showCloseButton={false}
          overlayClassName="bg-black/18 backdrop-blur-[1px]"
          className="w-[min(92vw,42rem)] max-w-none p-7 sm:max-w-none"
        >
          {linkConfirmState?.linkError === "target_not_existing" ? (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle className="text-2xl text-card-foreground">
                  계정 연동 불가
                </DialogTitle>
                <DialogDescription className={modalSubtleTextClassName}>
                  선택한 계정이 기존 회원이 아니라서 연동할 수 없습니다.
                </DialogDescription>
              </DialogHeader>

              <p className="rounded-lg border border-rose-300/30 bg-rose-300/10 px-3 py-2 text-sm text-rose-100">
                다른 소셜 계정으로 다시 시도해 주세요.
              </p>
              {linkErrorMessage ? (
                <p className="rounded-lg border border-rose-300/30 bg-rose-300/10 px-3 py-2 text-sm text-rose-100">
                  {linkErrorMessage}
                </p>
              ) : null}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleBackToLinkChoices}
                  className={cn(
                    modalSecondaryPillButtonClassName,
                    "px-5 py-2 text-sm font-semibold",
                  )}
                >
                  다른 계정 선택
                </button>
                <button
                  type="button"
                  onClick={handleContinueOriginalSignup}
                  className={cn(
                    modalPrimaryPillButtonClassName,
                    "px-5 py-2 text-sm font-bold",
                  )}
                >
                  온보딩 계속
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle className="text-2xl text-card-foreground">
                  기존 계정 연동 확인
                </DialogTitle>
                <DialogDescription className={modalSubtleTextClassName}>
                  기존 계정 정보를 확인한 뒤 맞으면 연동을 완료합니다.
                </DialogDescription>
              </DialogHeader>

              <div
                className={cn(modalPanelClassName, "rounded-2xl p-4 text-sm")}
              >
                {isLoadingLinkSummary ? (
                  <p className="text-white/58">
                    기존 계정 정보를 불러오는 중...
                  </p>
                ) : (
                  <>
                    {providerEmail ? (
                      <p>
                        <span className="text-white/54">이메일: </span>
                        <span className="font-medium text-white">
                          {providerEmail}
                        </span>
                      </p>
                    ) : null}
                    {providerNickname ? (
                      <p className="mt-2">
                        <span className="text-white/54">닉네임: </span>
                        <span className="font-medium text-white">
                          {providerNickname}
                        </span>
                      </p>
                    ) : null}
                    {!providerEmail && !providerNickname ? (
                      <p className="text-white/58">
                        표시할 계정 정보가 없습니다.
                      </p>
                    ) : null}
                  </>
                )}
              </div>

              <p className="text-sm text-white/82">
                이 계정이 맞나요? 맞다면{" "}
                <span className="font-semibold text-primary">
                  {targetProviderLabel}
                </span>{" "}
                계정을 현재 계정에 연결합니다.
              </p>

              {linkErrorMessage ? (
                <p className="rounded-lg border border-rose-300/30 bg-rose-300/10 px-3 py-2 text-sm text-rose-100">
                  {linkErrorMessage}
                </p>
              ) : null}

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleBackToLinkChoices}
                  className={cn(
                    modalSecondaryPillButtonClassName,
                    "px-5 py-2 text-sm font-semibold",
                  )}
                >
                  아니요, 돌아갈게요
                </button>
                <button
                  type="button"
                  onClick={handleConfirmLink}
                  disabled={isLoadingLinkSummary || isConfirmingLink}
                  className={cn(
                    modalPrimaryPillButtonClassName,
                    "px-5 py-2 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-55",
                  )}
                >
                  {isConfirmingLink ? "연동 중..." : "네, 이 계정이 맞아요"}
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );

  if (mode === "modal") {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="온보딩"
        className="pointer-events-auto fixed inset-0 z-[80] min-h-screen overflow-hidden text-card-foreground"
      >
        {content}
      </div>
    );
  }

  return (
    <main className="pointer-events-auto min-h-screen text-white">
      {content}
    </main>
  );
}
