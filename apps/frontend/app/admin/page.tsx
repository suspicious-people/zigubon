import { EmptyState } from "@/components/common/EmptyState";

export default function AdminPage() {
  return (
    <main className="p-6">
      <h1 className="text-2xl font-bold">Admin</h1>
      <EmptyState title="관리자 화면 준비 중" description="수집/클러스터링/요약 작업 상태를 확인합니다." />
    </main>
  );
}
