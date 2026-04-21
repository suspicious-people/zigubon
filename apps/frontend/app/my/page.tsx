import { EmptyState } from "@/components/common/EmptyState";

export default function MyPage() {
  return (
    <main className="p-6">
      <h1 className="text-2xl font-bold">My Personalization</h1>
      <EmptyState title="개인화 화면 준비 중" description="관심사/영향도 기반 추천 이슈를 표시합니다." />
    </main>
  );
}
