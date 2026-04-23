import { AppPageLayout } from "@/components/common/AppPageLayout";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { Chip } from "@/components/ui/action/chip";
import { Card, CardContent } from "@/components/ui/display/card";
import { Tag } from "@/components/ui/display/tag";

export default function AdminPage() {
  return (
    <AppPageLayout>
      <PageHeader
        title="Admin"
        description="수집/클러스터링/요약 작업 상태를 확인하는 화면 골격입니다."
        actions={<Tag variant="outline">준비중</Tag>}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Chip size="sm">수집</Chip>
        <Chip size="sm">클러스터링</Chip>
        <Chip size="sm">요약</Chip>
      </div>
      <Card className="bg-card/40">
        <CardContent className="pt-6">
          <EmptyState
            title="관리자 화면 준비 중"
            description="공통 레이아웃과 공통 컴포넌트를 우선 연결했습니다."
          />
        </CardContent>
      </Card>
    </AppPageLayout>
  );
}
