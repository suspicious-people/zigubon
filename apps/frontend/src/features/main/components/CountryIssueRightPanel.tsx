import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/action/button";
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
  const panelSectionClassName =
    "rounded-[1.15rem] bg-white/[0.04] p-4 shadow-[0_16px_40px_rgba(2,6,23,0.12)]";
  const sectionLabelClassName =
    "text-accent text-xs font-semibold uppercase tracking-[0.16em]";

  return (
    <aside
      className="absolute bottom-6 right-6 top-6 z-40 hidden flex-col overflow-hidden rounded-[1.5rem] border border-indigo-200/15 bg-card/75 p-4 shadow-[0_24px_70px_rgba(2,6,23,0.36)] ring-1 ring-white/5 backdrop-blur-xl lg:flex"
      style={{ width: "clamp(480px, 44vw, 760px)" }}
    >
      <div className="mb-4 flex items-start justify-between gap-3 border-b border-indigo-200/30 pb-4">
        <div>
          <p className="text-muted-foreground text-xs uppercase tracking-[0.16em]">
            Country
          </p>
          <h3 className="mt-1 text-lg font-semibold text-foreground">
            {countryName}
          </h3>
          <p className="text-muted-foreground mt-1 text-xs">ISO: {countryCode}</p>
        </div>
        <Button
          onClick={onClose}
          variant="ghost"
          size="icon-sm"
          className="rounded-full border border-indigo-200/30 bg-card/55 text-muted-foreground hover:bg-card/75 hover:text-foreground"
          aria-label="상세 패널 닫기"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <p className="text-accent mb-4 text-xs uppercase tracking-[0.18em]">
        {issueModeSectionTitle}
      </p>

      {!selectedIssue ? (
        <div className="text-muted-foreground rounded-[1.15rem] border border-dashed border-indigo-200/30 px-4 py-4 text-sm leading-relaxed">
          이슈를 클릭하면 오른쪽에서 이슈 상세와 서브이슈 목록을 볼 수 있습니다.
        </div>
      ) : (
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className={panelSectionClassName}>
            <p className={sectionLabelClassName}>
              1. 이슈 설명 요약
            </p>
            <h4 className="mt-1.5 text-base font-semibold text-foreground">
              {selectedSubIssue ? selectedSubIssue.title : selectedIssue.title}
            </h4>
            <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
              {issueSummary}
            </p>
            <div className="mt-3 flex justify-end">
              <Button
                onClick={() => setIsArticleModalOpen(true)}
                variant="outline"
                size="sm"
                className="border-border/80 bg-background/20 text-foreground shadow-none hover:bg-background/35 hover:text-foreground"
              >
                기사목록 보기
              </Button>
            </div>
          </div>

          {!selectedSubIssue && (
            <div className={panelSectionClassName}>
              <p className={sectionLabelClassName}>
                2. 이슈와 연관 국가 뽑기
              </p>
              {relatedCountries.length === 0 ? (
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                  연관 국가 데이터를 준비 중입니다.
                </p>
              ) : (
                <div className="mt-2 space-y-2">
                  {relatedCountries.map((country) => (
                    <div
                      key={country.iso}
                      className="rounded-xl bg-white/[0.02] px-3 py-2.5 backdrop-blur-xl"
                    >
                      <p className="text-sm font-semibold text-foreground">
                        {country.name} ({country.iso})
                      </p>
                      <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                        {country.description}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className={panelSectionClassName}>
            <p className={sectionLabelClassName}>
              {selectedSubIssue ? "2. 배경지식" : "3. 배경지식"}
            </p>
            <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
              {backgroundKnowledge}
            </p>
          </div>

          <div className={panelSectionClassName}>
            <p className={sectionLabelClassName}>
              {selectedSubIssue ? "3. 개인화" : "4. 개인화"}
            </p>
            <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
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
