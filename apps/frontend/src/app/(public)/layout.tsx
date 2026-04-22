import GlobeStageLayout from "@/components/common/GlobeStageLayout";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <GlobeStageLayout>{children}</GlobeStageLayout>;
}
