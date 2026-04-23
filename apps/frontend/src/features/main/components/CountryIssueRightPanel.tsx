import { X } from "lucide-react";
import { useMemo, useState } from "react";
import type { IssueData } from "@/features/main/components/globe.types";
import ArticleListModal from "@/features/article/components/ArticleListModal";

type RelatedCountryInfo = {
  iso: string;
  name: string;
  description: string;
};

type CountryIssueRightPanelProps = {
  countryName: string;
  countryCode: string;
  issues: IssueData[];
  selectedIssueId: string | null;
  selectedSubIssueId: string | null;
  issueSummary: string;
  backgroundKnowledge: string;
  personalizedImpact: string;
  relatedCountries: RelatedCountryInfo[];
  onClose: () => void;
  onSubIssueSelect?: (subIssueId: string) => void;
};

export default function CountryIssueRightPanel({
  countryName,
  countryCode,
  issues,
  selectedIssueId,
  selectedSubIssueId,
  issueSummary,
  backgroundKnowledge,
  personalizedImpact,
  relatedCountries,
  onClose,
  onSubIssueSelect: _onSubIssueSelect,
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

  const issueModeSectionTitle = selectedSubIssue
    ? "서브이슈 분석 모드"
    : "이슈 분석 모드";

  const [isArticleModalOpen, setIsArticleModalOpen] = useState(false);

  return (
    <aside
      className="absolute right-0 top-[73px] bottom-0 z-40 hidden flex-col border-l border-white/10 bg-[#0d1a2f]/88 p-4 backdrop-blur-md lg:flex"
      style={{ width: "clamp(480px, 44vw, 760px)" }}
    >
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

      <p className="mb-4 text-xs uppercase tracking-wide text-cyan-200/85">
        {issueModeSectionTitle}
      </p>

      {!selectedIssue ? (
        <div className="rounded-lg border border-dashed border-white/15 bg-white/[0.03] px-3 py-4 text-sm text-white/60">
          이슈를 클릭하면 오른쪽에서 이슈 상세와 서브이슈 목록을 볼 수 있습니다.
        </div>
      ) : (
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-cyan-100/80">
              1. 이슈 설명 요약
            </p>
            <h4 className="mt-1 text-base font-semibold text-white">
              {selectedSubIssue ? selectedSubIssue.title : selectedIssue.title}
            </h4>
            <p className="mt-2 text-sm leading-relaxed text-white/72">
              {issueSummary}
            </p>
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() => setIsArticleModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-100 transition-colors hover:bg-cyan-500/20"
              >
                기사목록 보기
              </button>
            </div>
          </div>

          {!selectedSubIssue && (
            <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-cyan-100/80">
                2. 이슈와 연관 국가 뽑기
              </p>
              {relatedCountries.length === 0 ? (
                <p className="mt-2 text-sm leading-relaxed text-white/65">
                  연관 국가 데이터를 준비 중입니다.
                </p>
              ) : (
                <div className="mt-2 space-y-2">
                  {relatedCountries.map((country) => (
                    <div
                      key={country.iso}
                      className="rounded-md border border-white/10 bg-[#102843]/55 px-2.5 py-2"
                    >
                      <p className="text-sm font-semibold text-cyan-100">
                        {country.name} ({country.iso})
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-white/75">
                        {country.description}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-cyan-100/80">
              {selectedSubIssue ? "2. 배경지식" : "3. 배경지식"}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-white/72">
              {backgroundKnowledge}
            </p>
          </div>

          <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-cyan-100/80">
              {selectedSubIssue ? "3. 개인화" : "4. 개인화"}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-white/72">
              {personalizedImpact}
            </p>
          </div>
        </div>
      )}

      {/* Article List Modal */}
      <ArticleListModal
        open={isArticleModalOpen}
        onOpenChange={setIsArticleModalOpen}
        issueId={selectedSubIssueId || selectedIssueId}
        title={selectedSubIssue ? selectedSubIssue.title : selectedIssue?.title || ""}
      />
    </aside>
  );
}
