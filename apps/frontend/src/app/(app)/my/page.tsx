import { AppPageLayout } from "@/components/common/AppPageLayout";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { Chip } from "@/components/ui/action/chip";
import { Card, CardContent } from "@/components/ui/display/card";
import { Tag } from "@/components/ui/display/tag";

export default function MyPage() {
  return (
    <AppPageLayout>
      <PageHeader
        title="My Personalization"
        description="관심사/영향도 기반 추천 화면 골격입니다."
        actions={<Tag variant="secondary">개인화</Tag>}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Chip size="sm" variant="outline">
          관심사
        </Chip>
        <Chip size="sm" variant="outline">
          추천 이슈
        </Chip>
        <Chip size="sm" variant="outline">
          영향 지표
        </Chip>
      </div>
      <Card className="bg-card/40">
        <CardContent className="pt-6">
          <EmptyState
            title="개인화 화면 준비 중"
            description="공통 컴포넌트 조합으로 이후 실제 UI를 얹기 쉽게 정리했습니다."
          />
        </CardContent>
      </Card>
    </AppPageLayout>
  );
}
