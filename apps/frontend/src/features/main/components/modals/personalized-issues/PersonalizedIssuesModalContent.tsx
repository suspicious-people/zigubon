"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, LoaderCircle, Lock } from "lucide-react";
import { fetchPersonalizedIssueRecommendations } from "@/features/main/components/modals/personalized-issues/personalized-issues.api";
import {
  type PersonalizedIssue,
  type PersonalizedIssuesStatus,
} from "@/features/main/components/modals/personalized-issues/personalized-issues.types";
import { cn } from "@/lib/utils";
import {
  modalInteractivePanelClassName,
  modalPanelClassName,
} from "@/components/ui/overlay/modal-styles";
import { useAuthStore } from "@/store/auth-store";
import { useUiStore } from "@/store/ui-store";

const PERSONALIZED_ISSUES_LIMIT = 10;
const PERSONALIZED_ISSUES_ERROR_MESSAGE =
  "맞춤 이슈를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";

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
          modalInteractivePanelClassName,
          "group w-full p-4 text-left transition-all hover:border-primary/35",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white/85">
            {issue.category}
          </span>
          <span className="text-xs text-white/65">
            관련 국가: {issue.country.name}
          </span>
        </div>
        <p className="mt-3 text-base font-semibold text-white transition-colors group-hover:text-primary">
          {issue.title}
        </p>
        {issue.recommendationReason ? (
          <p className="mt-2 text-sm leading-relaxed text-white/70">
            {issue.recommendationReason}
          </p>
        ) : null}
      </button>
    </li>
  );
}

function LoadingIssues() {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm text-white/75">
        <LoaderCircle className="h-4 w-4 animate-spin" />
        <span>맞춤 이슈를 불러오는 중입니다.</span>
      </div>
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className={cn(modalPanelClassName, "animate-pulse p-4")}
        >
          <div className="h-3 w-28 rounded bg-white/15" />
          <div className="mt-3 h-4 w-3/4 rounded bg-white/15" />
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
  const [status, setStatus] = useState<PersonalizedIssuesStatus>("loading");
  const [issues, setIssues] = useState<PersonalizedIssue[]>([]);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const issueGeneratedDate = useMemo(() => {
    if (!generatedAt) return null;
    return new Date(generatedAt).toLocaleDateString("ko-KR");
  }, [generatedAt]);

  useEffect(() => {
    if (!isLoggedIn) {
      return;
    }

    const controller = new AbortController();

    setStatus("loading");
    setErrorMessage(null);

    fetchPersonalizedIssueRecommendations(
      PERSONALIZED_ISSUES_LIMIT,
      controller.signal,
    )
      .then((result) => {
        setGeneratedAt(result.generatedAt);
        setIssues(result.issues);
        setStatus(result.issues.length > 0 ? "success" : "empty");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setIssues([]);
        setGeneratedAt(null);
        setErrorMessage(
          error instanceof Error && error.message
            ? error.message
            : PERSONALIZED_ISSUES_ERROR_MESSAGE,
        );
        setStatus("error");
      });

    return () => controller.abort();
  }, [isLoggedIn, personaPreferenceVersion]);

  const handleIssueClick = (issue: PersonalizedIssue) => {
    if (onIssueClick) {
      onIssueClick(issue);
    }
  };

  const handleOpenOnboardingSettings = () => {
    closeInfoModal();
    openOnboardingModal();
  };

  if (!isLoggedIn) {
    return (
      <section className="space-y-4">
        <div className="flex flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-white/20 bg-white/[0.04] px-4 py-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white/[0.06]">
            <Lock className="h-5 w-5 text-white/60" />
          </div>
          <div className="space-y-1.5">
            <p className="text-base font-semibold text-white/90">
              <button
                type="button"
                onClick={openLoginModal}
                className="underline underline-offset-2 transition-colors hover:text-white"
              >
                로그인
              </button>
              이 필요한 기능입니다.
            </p>
            <p className="text-sm text-white/55">
              <button
                type="button"
                onClick={openLoginModal}
                className="font-medium text-white/70 underline underline-offset-2 transition-colors hover:text-white"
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
      <div className={cn(modalPanelClassName, "p-3")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.14em] text-white/50">
              personalized issues
            </p>
            <p className="text-sm text-white/80">
              생성 기준일: {issueGeneratedDate ?? "-"}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3 text-right">
            <button
              type="button"
              onClick={handleOpenOnboardingSettings}
              className="rounded-full border border-white/10 bg-white/[0.035] px-3 py-1.5 text-xs font-semibold text-white/56 transition-colors hover:border-primary/28 hover:bg-primary/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/35"
            >
              나와 맞지 않다고 느끼나요?
            </button>
            <div>
              <p className="text-xs text-white/60">추천 이슈</p>
              <p className="text-lg font-semibold text-white">
                {issues.length}건
              </p>
            </div>
          </div>
        </div>
      </div>

      {status === "loading" && <LoadingIssues />}

      {status === "empty" && (
        <div className="rounded-xl border border-dashed border-white/20 bg-muted/25 px-4 py-8 text-center">
          <p className="text-base font-medium text-white/90">
            지금은 관심사와 충분히 가까운 이슈가 없습니다.
          </p>
          <p className="mt-1 text-sm text-white/65">
            새 이슈가 수집되면 맞춤 추천이 표시됩니다.
          </p>
        </div>
      )}

      {status === "error" && (
        <div className="rounded-xl border border-rose-300/30 bg-rose-950/25 px-4 py-5">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 text-rose-200" />
            <div>
              <p className="text-sm font-semibold text-rose-100">
                맞춤 이슈 로드 실패
              </p>
              <p className="mt-1 text-sm text-rose-100/80">
                {errorMessage ?? PERSONALIZED_ISSUES_ERROR_MESSAGE}
              </p>
            </div>
          </div>
        </div>
      )}

      {status === "success" && (
        <ul className="space-y-3">
          {issues.map((issue) => (
            <PersonalizedIssueCard
              key={issue.id}
              issue={issue}
              onClick={handleIssueClick}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
