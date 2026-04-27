import Header from "@/components/common/Header";
import { InfoModalDevTrigger } from "@/features/main/components/InfoModalDevTrigger";
import { InfoModalHost } from "@/features/main/components/InfoModalHost";
import { MainChatbotPanel } from "@/features/main/components/MainChatbotPanel";

export default function MainPage() {
  return (
    <div className="pointer-events-none relative h-full">
      <div className="pointer-events-auto">
        <Header />
      </div>
      <InfoModalDevTrigger />
      <MainChatbotPanel />
      <InfoModalHost />
    </div>
  );
}
