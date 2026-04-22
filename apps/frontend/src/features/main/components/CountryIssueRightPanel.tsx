import { X } from "lucide-react";
import { useMemo } from "react";
import type { IssueData } from "@/features/main/components/globe.types";

type CountryIssueRightPanelProps = {
  countryName: string;
  countryCode: string;
  countryOverview: string;
  issues: IssueData[];
  selectedIssueId: string | null;
  selectedSubIssueId: string | null;
  onIssueSelect: (issueId: string) => void;
  onSubIssueSelect: (subIssueId: string) => void;
  onClose: () => void;
};

export default function CountryIssueRightPanel({
  countryName,
  countryCode,
  countryOverview,
  issues,
  selectedIssueId,
  selectedSubIssueId,
  onIssueSelect,
  onSubIssueSelect,
  onClose,
}: CountryIssueRightPanelProps) {
  const selectedIssue = useMemo(() => {
    if (!selectedIssueId) return null;
    return issues.find((issue) => issue.id === selectedIssueId) ?? null;
  }, [issues, selectedIssueId]);

  const selectedSubIssue = useMemo(() => {
    if (!selectedIssue || !selectedSubIssueId) return null;
    return (
      selectedIssue.subIssues.find(
        (subIssue) => subIssue.id === selectedSubIssueId,
      ) ?? null
    );
  }, [selectedIssue, selectedSubIssueId]);

  return (
    <aside className="absolute right-0 top-[73px] bottom-0 z-40 hidden w-[360px] flex-col border-l border-white/10 bg-[#0d1a2f]/88 p-4 backdrop-blur-md lg:flex">
      <div className="mb-4 flex items-start justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-white/55">
            Country
          </p>
          <h3 className="mt-1 text-lg font-semibold text-white">
            {countryName}
          </h3>
          <p className="mt-1 text-xs text-white/60">ISO: {countryCode}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/70 transition hover:bg-white/15 hover:text-white"
          aria-label="상세 패널 닫기"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mb-4 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm leading-relaxed text-white/75">
        {countryOverview}
      </p>

      <div className="mb-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-white/55">
          Main Issues
        </p>
        <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
          {issues.map((issue, index) => {
            const isActive = issue.id === selectedIssueId;
            return (
              <button
                key={issue.id}
                type="button"
                onClick={() => onIssueSelect(issue.id)}
                className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition ${
                  isActive
                    ? "border-cyan-300/60 bg-cyan-300/18 text-cyan-100"
                    : "border-white/10 bg-white/5 text-white/75 hover:bg-white/12 hover:text-white"
                }`}
              >
                <span className="mr-1 text-white/45">{index + 1}.</span>
                {issue.title}
              </button>
            );
          })}
        </div>
      </div>

      {!selectedIssue ? (
        <div className="rounded-lg border border-dashed border-white/15 bg-white/[0.03] px-3 py-4 text-sm text-white/60">
          이슈를 클릭하면 오른쪽에서 이슈 상세와 서브이슈 목록을 볼 수 있습니다.
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3">
            <p className="text-xs uppercase tracking-wide text-white/50">
              {selectedSubIssue ? "Sub Issue" : "Issue Detail"}
            </p>
            <h4 className="mt-1 text-base font-semibold text-white">
              {selectedSubIssue ? selectedSubIssue.title : selectedIssue.title}
            </h4>
            <p className="mt-2 text-sm leading-relaxed text-white/72">
              {selectedSubIssue
                ? selectedSubIssue.detail
                : selectedIssue.summary}
            </p>
          </div>

          <div className="min-h-0 flex-1">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-white/55">
              Sub Issues
            </p>
            <div className="max-h-full space-y-1 overflow-y-auto pr-1">
              {selectedIssue.subIssues.map((subIssue) => {
                const isActive = subIssue.id === selectedSubIssueId;
                return (
                  <button
                    key={subIssue.id}
                    type="button"
                    onClick={() => onSubIssueSelect(subIssue.id)}
                    className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition ${
                      isActive
                        ? "border-sky-300/70 bg-sky-300/18 text-sky-100"
                        : "border-white/10 bg-white/5 text-white/70 hover:bg-white/12 hover:text-white"
                    }`}
                  >
                    {subIssue.title}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
