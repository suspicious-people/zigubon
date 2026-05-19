"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, LoaderCircle, Lock } from "lucide-react";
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
  "rounded-[1.35rem] border border-cyan-100/24 bg-slate-700/34 text-white shadow-[0_18px_44px_rgba(2,8,23,0.22)] ring-1 ring-white/8 backdrop-blur-sm";
const freshInteractivePanelClassName =
  "rounded-[1.35rem] border border-cyan-100/20 bg-slate-700/30 text-white shadow-[0_16px_38px_rgba(2,8,23,0.18)] ring-1 ring-white/7 backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:border-cyan-100/48 hover:bg-cyan-100/[0.075] hover:shadow-[0_20px_46px_rgba(8,145,178,0.13)]";

function getPersonaDisplayName(
  persona: PersonaProfile | PersonalizedIssuePersona | null,
) {
  return persona?.name.trim() || "현재 프로필";
}

function getPersonaTypeLabel(
  persona: PersonaProfile | PersonalizedIssuePersona | null,
) {
  if (persona?.perspectiveType === "COMPANY") {
    return "기업 프로필";
  }
  return "개인 프로필";
}

type PersonalizedIssueCardProps = {
  issue: PersonalizedIssue;
  onClick: (issue: PersonalizedIssue) => void;
};

function PersonalizedIssueCard({ issue, onClick }: PersonalizedIssueCardProps) {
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full border border-cyan-100/22 bg-cyan-100/9 px-2.5 py-1 text-[11px] font-bold text-cyan-50/82">
            {issue.category}
          </span>
          <span className="text-xs font-medium text-white/50">
            관련 국가: {issue.country.name}
          </span>
        </div>
        <p className="mt-3 text-base font-bold text-white/92 transition-colors group-hover:text-cyan-100">
          {issue.title}
        </p>
        {issue.recommendationReason ? (
          <p className="mt-2 text-sm leading-relaxed text-white/62">
            {issue.recommendationReason}
          </p>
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
  const openOnboardingModal = useUiStore((state) => state.openOnboardingModal);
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
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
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

  const issueGeneratedDate = useMemo(() => {
    if (!generatedAt) return null;
    return new Date(generatedAt).toLocaleDateString("ko-KR");
  }, [generatedAt]);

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
      setGeneratedAt(null);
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
        setGeneratedAt(result.generatedAt);
        setResponsePersona(result.persona);
        setIssues(result.issues);
        setStatus(result.issues.length > 0 ? "success" : "empty");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setIssues([]);
        setGeneratedAt(null);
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
    openOnboardingModal("profiles");
  };

  if (!isLoggedIn) {
    return (
      <section className="space-y-4">
        <div className="flex flex-col items-center justify-center gap-4 rounded-[1.35rem] border border-dashed border-cyan-100/28 bg-slate-700/32 px-4 py-10 text-center shadow-[0_18px_44px_rgba(2,8,23,0.22)] ring-1 ring-white/8">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-cyan-100/28 bg-cyan-100/9 text-cyan-50/76 shadow-[0_0_18px_rgba(103,232,249,0.12)]">
            <Lock className="h-5 w-5" />
          </div>
          <div className="space-y-1.5">
            <p className="text-base font-bold text-white/92">
              <button
                type="button"
                onClick={openLoginModal}
                className="text-cyan-100 underline underline-offset-2 transition-colors hover:text-white"
              >
                로그인
              </button>
              이 필요한 기능입니다.
            </p>
            <p className="text-sm text-white/56">
              <button
                type="button"
                onClick={openLoginModal}
                className="font-semibold text-cyan-100 underline underline-offset-2 transition-colors hover:text-white"
              >
                로그인
              </button>{" "}
              후 나만의 맞춤 이슈를 확인해보세요.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div
        className={cn(
          freshPanelClassName,
          "overflow-hidden bg-slate-700/34 p-4",
        )}
        style={{
          backgroundImage:
            "radial-gradient(circle at 80% 0%, rgba(103,232,249,0.11), transparent 38%)",
        }}
      >
        <div className="grid min-h-[8.75rem] grid-cols-[minmax(0,1fr)_8.75rem] gap-4 max-sm:grid-cols-1">
          <div className="min-w-0 space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-cyan-100/62">
              personalized issues
            </p>
            <p className="text-sm font-bold text-white/92">
              생성 기준일: {issueGeneratedDate ?? "-"}
            </p>
            <p className="min-h-4 truncate text-xs font-medium text-white/54">
              {selectedPersonaName} · {getPersonaTypeLabel(selectedPersona)}{" "}
              기준
            </p>
            <div className="grid grid-cols-[10.5rem_minmax(0,16.5rem)] gap-3 pt-4 max-sm:grid-cols-1">
              <label className="sr-only" htmlFor="personalized-issue-persona">
                맞춤 이슈 기준 프로필
              </label>
              <select
                id="personalized-issue-persona"
                value={selectedPersonaId ?? ""}
                disabled={personasLoading || personas.length === 0}
                onChange={(event) => setSelectedPersonaId(event.target.value)}
                className="h-10 w-full rounded-full border border-cyan-100/28 bg-white/[0.055] px-4 text-sm font-bold text-white/86 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] outline-none transition-colors hover:border-cyan-100/48 hover:bg-white/[0.075] focus-visible:ring-2 focus-visible:ring-cyan-200/35 disabled:cursor-wait disabled:opacity-50"
              >
                {personas.length === 0 ? (
                  <option
                    value=""
                    className="bg-slate-800 text-white"
                    style={{ backgroundColor: "#1f2937", color: "#f8fafc" }}
                  >
                    프로필 없음
                  </option>
                ) : (
                  personas.map((persona) => (
                    <option
                      key={persona.id}
                      value={persona.id}
                      className="bg-slate-800 text-white"
                      style={{ backgroundColor: "#1f2937", color: "#f8fafc" }}
                    >
                      {persona.name}
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                onClick={handleOpenOnboardingSettings}
                className="h-10 truncate rounded-full border border-cyan-100/28 bg-white/[0.045] px-4 text-sm font-bold text-white/56 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-colors hover:border-cyan-100/48 hover:bg-cyan-100/9 hover:text-cyan-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200/35"
              >
                나와 맞지 않다고 느끼나요?
              </button>
            </div>
          </div>
          <div className="flex h-full flex-col items-center justify-center rounded-[1.25rem] border border-cyan-100/22 bg-white/[0.035] text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
            {isLoading ? (
              <LoaderCircle className="mb-2 h-4 w-4 animate-spin text-cyan-100/72" />
            ) : null}
            <div>
              <p className="text-xs font-semibold text-white/54">추천 이슈</p>
              <p className="text-lg font-bold text-white/95">
                {issueCountLabel}
              </p>
            </div>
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
          <div className="flex min-h-[12rem] flex-col items-center justify-center rounded-[1.35rem] border border-dashed border-cyan-100/34 bg-slate-700/24 px-4 py-8 text-center shadow-[0_18px_40px_rgba(2,8,23,0.16)]">
            <p className="text-base font-bold text-white/92">
              맞춤 이슈를 계산할 프로필이 없습니다.
            </p>
            <p className="mt-1 text-sm text-white/58">
              프로필을 추가하면 개인/기업 관점별 추천 이슈를 볼 수 있습니다.
            </p>
            <button
              type="button"
              onClick={handleOpenOnboardingSettings}
              className="mt-4 rounded-full border border-cyan-100/30 bg-cyan-100/9 px-4 py-2 text-xs font-bold text-cyan-50/78 transition-colors hover:border-cyan-100/52 hover:bg-cyan-100/14 hover:text-white"
            >
              프로필 관리
            </button>
          </div>
        ) : status === "empty" ? (
          <div className="flex min-h-[12rem] flex-col items-center justify-center rounded-[1.35rem] border border-dashed border-cyan-100/34 bg-slate-700/24 px-4 py-8 text-center shadow-[0_18px_40px_rgba(2,8,23,0.16)]">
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
