"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, LoaderCircle } from "lucide-react";
import {
  PERSONALIZED_ISSUES_SCENARIO_DATA,
  PERSONALIZED_ISSUES_MOCK_RESPONSE,
} from "@/features/main/components/modals/personalized-issues/personalized-issues.mock";
import {
  normalizeIssueScore,
  type PersonalizedIssue,
  type PersonalizedIssuesMockScenario,
} from "@/features/main/components/modals/personalized-issues/personalized-issues.types";
import { cn } from "@/lib/utils";
import {
  modalInteractivePanelClassName,
  modalPanelClassName,
} from "@/components/ui/overlay/modal-styles";

const MOCK_SCENARIO_OPTIONS: Array<{
  value: PersonalizedIssuesMockScenario;
  label: string;
}> = [
  { value: "success", label: "정상" },
  { value: "loading", label: "로딩" },
  { value: "empty", label: "빈 상태" },
  { value: "error", label: "에러" },
];

const getScoreStyle = (score: number) => {
  if (score >= 85) {
    return {
      badge: "border-emerald-300/35 bg-emerald-300/15 text-emerald-100",
      bar: "bg-emerald-300",
    };
  }
  if (score >= 70) {
    return {
      badge: "border-cyan-300/35 bg-cyan-300/15 text-cyan-100",
      bar: "bg-cyan-300",
    };
  }
  return {
    badge: "border-amber-300/35 bg-amber-300/15 text-amber-100",
    bar: "bg-amber-300",
  };
};

const formatScore = (score: number) => `${normalizeIssueScore(score)}점`;

type ScoreBarProps = {
  label: string;
  score: number;
};

function ScoreBar({ label, score }: ScoreBarProps) {
  const normalizedScore = normalizeIssueScore(score);
  const scoreStyle = getScoreStyle(normalizedScore);

  return (
    <div className={cn(modalPanelClassName, "p-3")}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-white/70">{label}</p>
        <span
          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${scoreStyle.badge}`}
        >
          {formatScore(normalizedScore)}
        </span>
      </div>
      <div className="mt-2 h-1.5 rounded-full bg-white/10">
        <div
          className={`h-full rounded-full transition-all ${scoreStyle.bar}`}
          style={{ width: `${normalizedScore}%` }}
        />
      </div>
    </div>
  );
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
        <p className="mt-1 text-sm leading-relaxed text-white/70">
          {issue.summary}
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <ScoreBar label="중요도" score={issue.importanceScore} />
          <ScoreBar label="관련도" score={issue.relevanceScore} />
        </div>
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
          <div className="h-3 w-24 rounded bg-white/15" />
          <div className="mt-3 h-4 w-3/4 rounded bg-white/15" />
          <div className="mt-2 h-3 w-full rounded bg-white/10" />
          <div className="mt-1 h-3 w-5/6 rounded bg-white/10" />
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <div className="h-14 rounded bg-white/10" />
            <div className="h-14 rounded bg-white/10" />
          </div>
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
  const [scenario, setScenario] =
    useState<PersonalizedIssuesMockScenario>("success");
  const scenarioData = PERSONALIZED_ISSUES_SCENARIO_DATA[scenario];

  const averageImportance = useMemo(() => {
    if (scenarioData.issues.length === 0) return 0;
    const totalImportance = scenarioData.issues.reduce(
      (sum, issue) => sum + issue.importanceScore,
      0,
    );
    return Math.round(totalImportance / scenarioData.issues.length);
  }, [scenarioData.issues]);

  const issueGeneratedDate = useMemo(() => {
    return new Date(
      PERSONALIZED_ISSUES_MOCK_RESPONSE.generatedAt,
    ).toLocaleDateString("ko-KR");
  }, []);

  const handleIssueClick = (issue: PersonalizedIssue) => {
    if (onIssueClick) {
      onIssueClick(issue);
    }
  };

  return (
    <section className="space-y-4">
      <div className={cn(modalPanelClassName, "p-3")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.14em] text-white/50">
              personalized issue mock
            </p>
            <p className="text-sm text-white/80">
              생성 기준일: {issueGeneratedDate}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-white/60">평균 중요도</p>
            <p className="text-lg font-semibold text-white">
              {formatScore(averageImportance)}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {MOCK_SCENARIO_OPTIONS.map((option) => {
          const isActive = scenario === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => setScenario(option.value)}
              className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                isActive
                  ? "border-primary/55 bg-primary/20 text-card-foreground"
                  : "border-white/15 bg-white/[0.04] text-muted-foreground hover:bg-white/[0.12] hover:text-card-foreground"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {scenarioData.status === "loading" && <LoadingIssues />}

      {scenarioData.status === "empty" && (
        <div className="rounded-xl border border-dashed border-white/20 bg-muted/25 px-4 py-8 text-center">
          <p className="text-base font-medium text-white/90">
            오늘은 추천할 맞춤 이슈가 없습니다.
          </p>
          <p className="mt-1 text-sm text-white/65">
            관심 태그를 수정하면 새로운 추천이 표시됩니다.
          </p>
        </div>
      )}

      {scenarioData.status === "error" && (
        <div className="rounded-xl border border-rose-300/30 bg-rose-950/25 px-4 py-5">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 text-rose-200" />
            <div>
              <p className="text-sm font-semibold text-rose-100">
                맞춤 이슈 로드 실패
              </p>
              <p className="mt-1 text-sm text-rose-100/80">
                {scenarioData.errorMessage}
              </p>
            </div>
          </div>
        </div>
      )}

      {scenarioData.status === "success" && (
        <ul className="space-y-3">
          {scenarioData.issues.map((issue) => (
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
