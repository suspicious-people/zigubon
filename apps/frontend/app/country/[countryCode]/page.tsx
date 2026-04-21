import { EmptyState } from "@/components/common/EmptyState";

type CountryPageProps = {
  params: {
    countryCode: string;
  };
};

export default function CountryPage({ params }: CountryPageProps) {
  return (
    <main className="p-6">
      <h1 className="text-2xl font-bold">Country: {params.countryCode.toUpperCase()}</h1>
      <EmptyState title="국가 상세 준비 중" description="국가별 이슈/영향 지표를 연결할 예정입니다." />
    </main>
  );
}
