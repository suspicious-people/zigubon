import { AppPageLayout } from "@/components/common/AppPageLayout";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Tag } from "@/components/ui/tag";

type CountryPageProps = {
  params: {
    countryCode: string;
  };
};

export default function CountryPage({ params }: CountryPageProps) {
  const countryCode = params.countryCode.toUpperCase();

  return (
    <AppPageLayout>
      <PageHeader
        title={`Country: ${countryCode}`}
        description="국가별 이슈/영향 지표를 연결할 화면 골격입니다."
        actions={<Tag variant="secondary">국가</Tag>}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Chip size="sm" variant="selected">
          {countryCode}
        </Chip>
        <Chip size="sm" variant="outline">
          국가 개요
        </Chip>
        <Chip size="sm" variant="outline">
          관련 이슈
        </Chip>
      </div>
      <Card className="bg-card/40">
        <CardContent className="pt-6">
          <EmptyState
            title="국가 상세 준비 중"
            description="공통 컨테이너/헤더/카드 구조로 페이지 골격을 구성했습니다."
          />
        </CardContent>
      </Card>
    </AppPageLayout>
  );
}
