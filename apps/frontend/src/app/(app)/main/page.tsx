import Header from "@/components/common/Header";
import { InfoModalDevTrigger } from "@/features/main/components/InfoModalDevTrigger";
import { InfoModalHost } from "@/features/main/components/InfoModalHost";

export default function MainPage() {
  return (
    <div className="pointer-events-auto relative h-full">
      <Header />
      <InfoModalDevTrigger />
      <InfoModalHost />
    </div>
  );
}
