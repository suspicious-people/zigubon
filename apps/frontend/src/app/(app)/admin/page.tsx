import { AppPageLayout } from "@/components/common/AppPageLayout";
import { PageHeader } from "@/components/common/PageHeader";
import { Tag } from "@/components/ui/display/tag";
import { AdminClusteringReportsPanel } from "@/features/admin/components/AdminClusteringReportsPanel";

export default function AdminPage() {
  return (
    <AppPageLayout>
      <PageHeader
        title="Admin"
        description="파이프라인 실행 산출물과 운영 상태를 확인합니다."
        actions={<Tag variant="outline">ADMIN</Tag>}
      />
      <AdminClusteringReportsPanel />
    </AppPageLayout>
  );
}
