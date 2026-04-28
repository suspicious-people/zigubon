import FloatingAuthControls from "@/components/common/FloatingAuthControls";
import { InfoModalDevTrigger } from "@/features/main/components/InfoModalDevTrigger";
import { InfoModalHost } from "@/features/main/components/InfoModalHost";
import { MainChatbotPanel } from "@/features/main/components/MainChatbotPanel";

export default function MainPage() {
  return (
    <div className="pointer-events-none relative h-full">
      <FloatingAuthControls />
      <InfoModalDevTrigger />
      <MainChatbotPanel />
      <InfoModalHost />
    </div>
  );
}
