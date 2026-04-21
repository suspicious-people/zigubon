import { EmptyState } from "@/components/common/EmptyState";

type IssuePageProps = {
  params: {
    issueId: string;
  };
};

export default function IssuePage({ params }: IssuePageProps) {
  return (
    <main className="p-6">
      <h1 className="text-2xl font-bold">Issue: {params.issueId}</h1>
      <EmptyState title="이슈 상세 준비 중" description="클러스터 요약과 관련 기사 목록을 붙일 예정입니다." />
    </main>
  );
}
