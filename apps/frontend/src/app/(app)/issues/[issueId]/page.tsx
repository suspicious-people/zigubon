import { AppPageLayout } from "@/components/common/AppPageLayout";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { Chip } from "@/components/ui/action/chip";
import { Card, CardContent } from "@/components/ui/display/card";
import { Tag } from "@/components/ui/display/tag";

type IssuePageProps = {
  params: {
    issueId: string;
  };
};

export default function IssuePage({ params }: IssuePageProps) {
  return (
    <AppPageLayout>
      <PageHeader
        title={`Issue: ${params.issueId}`}
        description="클러스터 요약과 관련 기사 목록을 연결할 화면 골격입니다."
        actions={<Tag variant="secondary">이슈</Tag>}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Chip size="sm" variant="selected">
          {params.issueId}
        </Chip>
        <Chip size="sm" variant="outline">
          개요
        </Chip>
        <Chip size="sm" variant="outline">
          관련 기사
        </Chip>
      </div>
      <Card className="bg-card/40">
        <CardContent className="pt-6">
          <EmptyState
            title="이슈 상세 준비 중"
            description="공통 레이아웃 기반으로 상세 섹션을 쌓을 준비가 끝났습니다."
          />
        </CardContent>
      </Card>
    </AppPageLayout>
  );
}
