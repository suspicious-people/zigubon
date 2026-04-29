import FloatingAuthControls from "@/components/common/FloatingAuthControls";
import { InfoModalHost } from "@/features/main/components/modals/InfoModalHost";
import { MainChatbotPanel } from "@/features/main/components/MainChatbotPanel";

export default function MainPage() {
  return (
    <div className="pointer-events-none relative h-full">
      <FloatingAuthControls />
      <MainChatbotPanel />
      <InfoModalHost />
    </div>
  );
}
