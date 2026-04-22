import Header from "@/components/common/Header";
import GlobeScene from "@/features/main/components/GlobeScene";

export default function GlobeShell() {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <GlobeScene />
    </div>
  );
}
