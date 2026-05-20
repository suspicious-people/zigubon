"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  LoaderCircle,
  Lock,
  SlidersHorizontal,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/form/select";
import { fetchPersonalizedIssueRecommendations } from "@/features/main/components/modals/personalized-issues/personalized-issues.api";
import {
  type PersonalizedIssue,
  type PersonalizedIssuePersona,
  type PersonalizedIssuesStatus,
} from "@/features/main/components/modals/personalized-issues/personalized-issues.types";
import { usePersonas } from "@/features/profile/hooks";
import type { PersonaProfile } from "@/features/profile/types";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth-store";
import { useUiStore } from "@/store/ui-store";

const PERSONALIZED_ISSUES_LIMIT = 10;
const PERSONALIZED_ISSUES_ERROR_MESSAGE =
  "맞춤 이슈를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";
const freshPanelClassName =
  "rounded-[1.35rem] border border-transparent bg-white/[0.055] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_14px_34px_rgba(2,8,23,0.14)] ring-1 ring-white/7 backdrop-blur-sm";
const freshInteractivePanelClassName =
  "rounded-[1.35rem] border border-transparent bg-white/[0.055] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_14px_34px_rgba(2,8,23,0.14)] ring-1 ring-white/7 backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:border-transparent hover:bg-cyan-100/[0.09] hover:shadow-[0_20px_46px_rgba(8,145,178,0.13)]";
const ISO_A3_TO_A2: Record<string, string> = {
  CHN: "CN",
  DEU: "DE",
  FRA: "FR",
  GBR: "GB",
  IND: "IN",
  IRN: "IR",
  ISR: "IL",
  JPN: "JP",
  KOR: "KR",
  NLD: "NL",
  PRK: "KP",
  RUS: "RU",
  SAU: "SA",
  TWN: "TW",
  USA: "US",
  VNM: "VN",
};

function getPersonaDisplayName(
  persona: PersonaProfile | PersonalizedIssuePersona | null,
) {
  return persona?.name.trim() || "현재 프로필";
}

type PersonalizedIssueCardProps = {
  issue: PersonalizedIssue;
  onClick: (issue: PersonalizedIssue) => void;
};

function getDisplayCategory(category: string | null) {
  const trimmedCategory = category?.trim();
  if (!trimmedCategory) return null;
  if (trimmedCategory === "일반" || trimmedCategory === "기타") return null;
  return trimmedCategory;
}

function getCountryFlagIconUrl(countryCode: string | null | undefined) {
  const normalizedCode = countryCode?.trim().toUpperCase();
  if (!normalizedCode) return null;

  const isoAlpha2 = /^[A-Z]{2}$/.test(normalizedCode)
    ? normalizedCode
    : ISO_A3_TO_A2[normalizedCode];
  if (!isoAlpha2) return null;

  return `/api/flags/${isoAlpha2.toLowerCase()}.png?size=icon`;
}

function getIssueObservationLabel(issue: PersonalizedIssue) {
  if (issue.observation.isCurrent) {
    return "🔥 현재 이슈";
  }
  if (!issue.observation.observedAt) {
    return null;
  }

  const observedAt = new Date(issue.observation.observedAt);
  if (Number.isNaN(observedAt.getTime())) {
    return null;
  }

  const nowParts = getSeoulDateTimeParts(new Date());
  const observedParts = getSeoulDateTimeParts(observedAt);
  const timeLabel = `${observedParts.hour}:00`;
  if (
    nowParts.year === observedParts.year &&
    nowParts.month === observedParts.month &&
    nowParts.day === observedParts.day
  ) {
    return `${timeLabel}까지 관측`;
  }

  return `${Number(observedParts.month)}월 ${Number(observedParts.day)}일 ${timeLabel}까지 관측`;
}

function getSeoulDateTimeParts(value: Date) {
  const parts = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);

  const partMap = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return {
    year: partMap.year ?? "",
    month: partMap.month ?? "",
    day: partMap.day ?? "",
    hour: partMap.hour ?? "00",
  };
}

function PersonalizedIssueCard({ issue, onClick }: PersonalizedIssueCardProps) {
  const displayCategory = getDisplayCategory(issue.category);
  const flagIconUrl = getCountryFlagIconUrl(issue.country.code);
  const observationLabel = getIssueObservationLabel(issue);

  return (
    <li>
      <button
        type="button"
        onClick={() => onClick(issue)}
        className={cn(
          freshInteractivePanelClassName,
          "group w-full p-4 text-left",
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          {displayCategory ? (
            <span className="rounded-full border border-transparent bg-cyan-100/9 px-2.5 py-1 text-[11px] font-bold text-cyan-50/82">
              {displayCategory}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200/55 bg-sky-200/[0.11] px-2.5 py-1 text-[11px] font-bold leading-none text-sky-50/82">
            {flagIconUrl ? (
              <img
                src={flagIconUrl}
                alt=""
                aria-hidden="true"
                className="h-3.5 w-3.5 rounded-full object-cover ring-1 ring-white/20"
                loading="lazy"
              />
            ) : null}
            {issue.country.name}
          </span>
          {observationLabel ? (
            <span className="rounded-full border border-amber-100/25 bg-amber-200/[0.09] px-2.5 py-1 text-[11px] font-bold leading-none text-amber-50/86">
              {observationLabel}
            </span>
          ) : null}
        </div>
        <p className="mt-3 text-base font-bold text-white/92 transition-colors group-hover:text-cyan-100">
          {issue.title}
        </p>
        <div
          aria-hidden="true"
          className="mt-2 h-px w-12 rounded-full bg-teal-200/55"
        />
        {issue.recommendationReason ? (
          <div className="mt-2">
            <p className="text-[11px] font-bold text-cyan-50/70">추천 이유</p>
            <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-white/66">
              {issue.recommendationReason}
            </p>
          </div>
        ) : null}
      </button>
    </li>
  );
}

function LoadingIssues() {
  return (
    <div className="min-h-[12rem] space-y-3">
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className={cn(freshPanelClassName, "h-[4.75rem] animate-pulse p-4")}
        >
          <div className="h-3 w-28 rounded bg-cyan-100/12" />
          <div className="mt-3 h-4 w-3/4 rounded bg-white/10" />
        </div>
      ))}
    </div>
  );
}

type PersonalizedIssuesModalContentProps = {
  onIssueClick?: (issue: PersonalizedIssue) => void;
};

export default function PersonalizedIssuesModalContent({
  onIssueClick,
}: PersonalizedIssuesModalContentProps) {
  const isLoggedIn = useAuthStore((state) => state.isLoggedIn);
  const openLoginModal = useUiStore((state) => state.openLoginModal);
  const openMyPageModal = useUiStore((state) => state.openMyPageModal);
  const closeInfoModal = useUiStore((state) => state.closeInfoModal);
  const personaPreferenceVersion = useUiStore(
    (state) => state.personaPreferenceVersion,
  );
  const {
    personas,
    loading: personasLoading,
    error: personasError,
    refetch: refetchPersonas,
  } = usePersonas(isLoggedIn);
  const [selectedPersonaId, setSelectedPersonaId] = useState<string | null>(
    null,
  );
  const [status, setStatus] = useState<PersonalizedIssuesStatus>("loading");
  const [issues, setIssues] = useState<PersonalizedIssue[]>([]);
  const [responsePersona, setResponsePersona] =
    useState<PersonalizedIssuePersona | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const defaultPersona = useMemo(
    () => personas.find((persona) => persona.isDefault) ?? personas[0] ?? null,
    [personas],
  );
  const selectedPersona = useMemo(
    () =>
      personas.find((persona) => persona.id === selectedPersonaId) ??
      responsePersona ??
      defaultPersona,
    [defaultPersona, personas, responsePersona, selectedPersonaId],
  );
  const selectedPersonaName = getPersonaDisplayName(selectedPersona);
  const isLoading = status === "loading" || personasLoading;
  const issueCountLabel = isLoading ? "-" : `${issues.length}건`;

  useEffect(() => {
    if (!isLoggedIn) {
      setSelectedPersonaId(null);
      setResponsePersona(null);
      return;
    }

    if (personas.length === 0) return;
    if (
      selectedPersonaId &&
      personas.some((persona) => persona.id === selectedPersonaId)
    ) {
      return;
    }

    setSelectedPersonaId(defaultPersona?.id ?? personas[0]?.id ?? null);
  }, [defaultPersona?.id, isLoggedIn, personas, selectedPersonaId]);

  useEffect(() => {
    if (!isLoggedIn) return;
    void refetchPersonas();
  }, [isLoggedIn, personaPreferenceVersion, refetchPersonas]);

  useEffect(() => {
    if (!isLoggedIn) {
      return;
    }
    if (personasLoading) {
      return;
    }
    if (!selectedPersonaId) {
      setIssues([]);
      setResponsePersona(null);
      setStatus("empty");
      return;
    }

    const controller = new AbortController();

    setStatus("loading");
    setErrorMessage(null);

    fetchPersonalizedIssueRecommendations(
      PERSONALIZED_ISSUES_LIMIT,
      selectedPersonaId,
      controller.signal,
    )
      .then((result) => {
        setResponsePersona(result.persona);
        setIssues(result.issues);
        setStatus(result.issues.length > 0 ? "success" : "empty");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setIssues([]);
        setResponsePersona(null);
        setErrorMessage(
          error instanceof Error && error.message
            ? error.message
            : PERSONALIZED_ISSUES_ERROR_MESSAGE,
        );
        setStatus("error");
      });

    return () => controller.abort();
  }, [isLoggedIn, personasLoading, selectedPersonaId]);

  const handleIssueClick = (issue: PersonalizedIssue) => {
    if (onIssueClick) {
      onIssueClick(issue);
    }
  };

  const handleOpenOnboardingSettings = () => {
    closeInfoModal();
    openMyPageModal();
  };

  if (!isLoggedIn) {
    return (
      <section className="space-y-4">
        <div className="flex flex-col items-center justify-center gap-4 rounded-[1.35rem] border border-transparent bg-white/[0.055] px-4 py-10 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_14px_34px_rgba(2,8,23,0.14)] ring-1 ring-white/7">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-cyan-100/28 bg-cyan-100/9 text-cyan-50/76 shadow-[0_0_18px_rgba(103,232,249,0.12)]">
            <Lock className="h-5 w-5" />
          </div>
          <div className="space-y-1.5">
            <p className="text-base font-bold text-white/92">
              로그인이 필요한 기능입니다.
            </p>
            <p className="text-sm text-white/56">
              로그인 후 나만의 맞춤 이슈를 확인해보세요.
            </p>
          </div>
          <button
            type="button"
            onClick={openLoginModal}
            className="rounded-full border border-transparent bg-cyan-100/9 px-4 py-2 text-xs font-bold text-cyan-50/78 transition-colors hover:border-transparent hover:bg-cyan-100/14 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200/35"
          >
            로그인하기
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div
        className={cn(
          freshPanelClassName,
          "overflow-hidden bg-white/[0.045] p-2.5",
        )}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <label className="sr-only" id="personalized-issue-persona-label">
            맞춤 이슈 기준 프로필
          </label>
          <Select
            value={selectedPersonaId ?? ""}
            disabled={personasLoading || personas.length === 0}
            onValueChange={setSelectedPersonaId}
          >
            <SelectTrigger
              aria-labelledby="personalized-issue-persona-label"
              className="h-9 w-[min(9.25rem,100%)] min-w-0 rounded-full border border-white/10 bg-white/[0.04] px-3.5 text-sm font-bold text-white/86 shadow-none ring-0 transition-colors hover:border-cyan-100/26 hover:bg-white/[0.065] focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-cyan-200/30 disabled:cursor-wait disabled:opacity-50 max-sm:flex-1 *:data-[slot=select-value]:truncate [&_svg]:text-white/58"
            >
              <SelectValue placeholder="프로필 없음" />
            </SelectTrigger>
            <SelectContent
              align="start"
              sideOffset={6}
              className="z-[70] max-h-64 overflow-hidden rounded-[1.15rem] border border-transparent bg-slate-950/86 p-1.5 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_24px_60px_rgba(2,8,23,0.46)] ring-1 ring-white/10 backdrop-blur-xl [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:!hidden [&_[data-slot=select-scroll-down-button]]:hidden [&_[data-slot=select-scroll-up-button]]:hidden"
            >
              {personas.map((persona) => (
                <SelectItem
                  key={persona.id}
                  value={persona.id}
                  className="rounded-[0.9rem] py-2.5 pr-9 pl-3 text-sm font-bold text-white/78 outline-none transition-colors focus:bg-cyan-100/12 focus:text-white data-[state=checked]:bg-white/[0.08] data-[state=checked]:text-cyan-50 [&_svg]:text-cyan-100/78"
                >
                  {persona.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <button
            type="button"
            onClick={handleOpenOnboardingSettings}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.035] px-3 text-xs font-bold text-white/58 transition-colors hover:border-cyan-100/26 hover:bg-cyan-100/8 hover:text-cyan-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200/30"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>정보 수정</span>
          </button>
          <div className="ml-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-teal-200/26 bg-teal-300/8 px-3 text-xs font-bold text-teal-100/86 max-sm:ml-0">
            {isLoading ? (
              <LoaderCircle className="h-3.5 w-3.5 animate-spin text-teal-100/72" />
            ) : null}
            <span className="text-white/48">추천 이슈</span>
            <span className="text-white/92">{issueCountLabel}</span>
          </div>
        </div>
      </div>

      <div className="min-h-[12rem]">
        {status === "loading" && <LoadingIssues />}

        {personasError ? (
          <div className="min-h-[12rem] rounded-[1.35rem] border border-rose-200/28 bg-rose-950/22 px-4 py-5 shadow-[0_18px_40px_rgba(127,29,29,0.13)]">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 text-rose-200" />
              <div>
                <p className="text-sm font-bold text-rose-100">
                  프로필 로드 실패
                </p>
                <p className="mt-1 text-sm text-rose-100/72">{personasError}</p>
              </div>
            </div>
          </div>
        ) : !personasLoading && personas.length === 0 ? (
          <div className="flex min-h-[12rem] flex-col items-center justify-center rounded-[1.35rem] border border-transparent bg-white/[0.055] px-4 py-8 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_14px_34px_rgba(2,8,23,0.14)]">
            <p className="text-base font-bold text-white/92">
              맞춤 이슈를 계산할 프로필이 없습니다.
            </p>
            <p className="mt-1 text-sm text-white/58">
              프로필을 추가하면 개인/기업 관점별 추천 이슈를 볼 수 있습니다.
            </p>
            <button
              type="button"
              onClick={handleOpenOnboardingSettings}
              className="mt-4 rounded-full border border-transparent bg-cyan-100/9 px-4 py-2 text-xs font-bold text-cyan-50/78 transition-colors hover:border-transparent hover:bg-cyan-100/14 hover:text-white"
            >
              프로필 관리
            </button>
          </div>
        ) : status === "empty" ? (
          <div className="flex min-h-[12rem] flex-col items-center justify-center rounded-[1.35rem] border border-transparent bg-white/[0.055] px-4 py-8 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_14px_34px_rgba(2,8,23,0.14)]">
            <p className="text-base font-bold text-white/92">
              지금은 {selectedPersonaName} 기준으로 충분히 가까운 이슈가
              없습니다.
            </p>
            <p className="mt-1 text-sm text-white/58">
              새 이슈가 수집되면 맞춤 추천이 표시됩니다.
            </p>
          </div>
        ) : null}

        {status === "error" && (
          <div className="min-h-[12rem] rounded-[1.35rem] border border-rose-200/28 bg-rose-950/22 px-4 py-5 shadow-[0_18px_40px_rgba(127,29,29,0.13)]">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 text-rose-200" />
              <div>
                <p className="text-sm font-bold text-rose-100">
                  맞춤 이슈 로드 실패
                </p>
                <p className="mt-1 text-sm text-rose-100/72">
                  {errorMessage ?? PERSONALIZED_ISSUES_ERROR_MESSAGE}
                </p>
              </div>
            </div>
          </div>
        )}

        {status === "success" && (
          <ul className="min-h-[12rem] space-y-3">
            {issues.map((issue) => (
              <PersonalizedIssueCard
                key={issue.id}
                issue={issue}
                onClick={handleIssueClick}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
