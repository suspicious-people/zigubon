"use client";

import type { InfoModalType } from "@/store/ui-store";
import { useUiStore } from "@/store/ui-store";

const DEV_TRIGGER_ITEMS: Array<{ type: InfoModalType; label: string }> = [
  { type: "national_top_issues", label: "전국 Top 이슈" },
  { type: "personalized_issues", label: "맞춤 이슈" },
  { type: "weather", label: "날씨 정보" },
];

export function InfoModalDevTrigger() {
  const openInfoModal = useUiStore((state) => state.openInfoModal);

  return (
    <section className="pointer-events-auto absolute left-4 top-20 z-40 w-[calc(100%-2rem)] max-w-xs rounded-2xl border border-white/15 bg-black/35 p-3 text-white shadow-lg backdrop-blur-md sm:left-6 sm:top-24">
      <p className="mb-2 text-xs font-medium text-white/70">
        DEV: 정보 모달 테스트
      </p>
      <div className="flex flex-col gap-2">
        {DEV_TRIGGER_ITEMS.map((item) => (
          <button
            key={item.type}
            type="button"
            onClick={() => openInfoModal(item.type)}
            className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-left text-sm font-medium transition-colors hover:bg-white/15"
          >
            {item.label}
          </button>
        ))}
      </div>
    </section>
  );
}
