"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, LoaderCircle } from "lucide-react";
import {
  WORLD_TOP_ISSUES_MOCK_RESPONSE,
  WORLD_TOP_ISSUES_SCENARIO_DATA,
} from "@/features/main/components/modals/world-top-issues/world-top-issues.mock";
import {
  normalizeWorldTopIssueScore,
  type WorldTopIssue,
  type WorldTopIssuesMockScenario,
} from "@/features/main/components/modals/world-top-issues/world-top-issues.types";
import { cn } from "@/lib/utils";
import {
  modalInteractivePanelClassName,
  modalPanelClassName,
} from "@/components/ui/overlay/modal-styles";

const MOCK_SCENARIO_OPTIONS: Array<{
  value: WorldTopIssuesMockScenario;
  label: string;
}> = [
  { value: "success", label: "정상" },
  { value: "loading", label: "로딩" },
  { value: "empty", label: "빈 상태" },
  { value: "error", label: "에러" },
];

const getScoreStyle = (score: number) => {
  if (score >= 90) {
    return {
      badge: "border-rose-300/35 bg-rose-300/15 text-rose-100",
      bar: "bg-rose-300",
    };
  }
  if (score >= 75) {
    return {
      badge: "border-amber-300/35 bg-amber-300/15 text-amber-100",
      bar: "bg-amber-300",
    };
  }
  return {
    badge: "border-sky-300/35 bg-sky-300/15 text-sky-100",
    bar: "bg-sky-300",
  };
};

const formatScore = (score: number) =>
  `${normalizeWorldTopIssueScore(score)}점`;

type ScoreBarProps = {
  label: string;
  score: number;
};

function ScoreBar({ label, score }: ScoreBarProps) {
  const normalizedScore = normalizeWorldTopIssueScore(score);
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

type WorldTopIssueCardProps = {
  issue: WorldTopIssue;
  onClick: (issue: WorldTopIssue) => void;
};

function WorldTopIssueCard({ issue, onClick }: WorldTopIssueCardProps) {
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
            대표 국가: {issue.primaryCountry.name}
          </span>
        </div>
        <p className="mt-3 text-base font-semibold text-white transition-colors group-hover:text-primary">
          {issue.title}
        </p>
        <p className="mt-1 text-sm leading-relaxed text-white/70">
          {issue.summary}
        </p>
        <p className="mt-2 text-xs text-white/65">
          주요 국가:{" "}
          {issue.majorCountries.map((country) => country.name).join(" · ")}
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <ScoreBar label="중요도" score={issue.importanceScore} />
          <ScoreBar label="영향도" score={issue.impactScore} />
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
        <span>세계 Top 이슈를 불러오는 중입니다.</span>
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
          <div className="mt-4 h-3 w-2/3 rounded bg-white/10" />
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <div className="h-14 rounded bg-white/10" />
            <div className="h-14 rounded bg-white/10" />
          </div>
        </div>
      ))}
    </div>
  );
}

type WorldTopIssuesModalContentProps = {
  onIssueClick?: (issue: WorldTopIssue) => void;
};

export default function WorldTopIssuesModalContent({
  onIssueClick,
}: WorldTopIssuesModalContentProps) {
  const [scenario, setScenario] =
    useState<WorldTopIssuesMockScenario>("success");
  const scenarioData = WORLD_TOP_ISSUES_SCENARIO_DATA[scenario];

  const averageImpact = useMemo(() => {
    if (scenarioData.issues.length === 0) return 0;
    const totalImpact = scenarioData.issues.reduce(
      (sum, issue) => sum + issue.impactScore,
      0,
    );
    return Math.round(totalImpact / scenarioData.issues.length);
  }, [scenarioData.issues]);

  const issueGeneratedDate = useMemo(
    () =>
      new Date(WORLD_TOP_ISSUES_MOCK_RESPONSE.generatedAt).toLocaleDateString(
        "ko-KR",
      ),
    [],
  );

  const handleIssueClick = (issue: WorldTopIssue) => {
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
              world top issues mock
            </p>
            <p className="text-sm text-white/80">
              집계 기준일: {issueGeneratedDate}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-white/60">
              이슈 {scenarioData.issues.length}건 · 평균 영향도
            </p>
            <p className="text-lg font-semibold text-white">
              {formatScore(averageImpact)}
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
            오늘 집계된 세계 Top 이슈가 없습니다.
          </p>
          <p className="mt-1 text-sm text-white/65">
            수집 데이터가 확보되면 최신 이슈가 표시됩니다.
          </p>
        </div>
      )}

      {scenarioData.status === "error" && (
        <div className="rounded-xl border border-rose-300/30 bg-rose-950/25 px-4 py-5">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 text-rose-200" />
            <div>
              <p className="text-sm font-semibold text-rose-100">
                세계 Top 이슈 로드 실패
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
            <WorldTopIssueCard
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
