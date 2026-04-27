"use client";

import type { ReactNode } from "react";
import type { InfoModalType } from "@/store/ui-store";
import { useUiStore } from "@/store/ui-store";
import { InfoModalLayout } from "@/features/main/components/InfoModalLayout";

type InfoModalContent = {
  title: string;
  description: string;
  body: ReactNode;
};

const INFO_MODAL_CONTENTS: Record<InfoModalType, InfoModalContent> = {
  national_top_issues: {
    title: "전국 Top 이슈 목록",
    description: "전국 단위에서 주목도 높은 이슈를 확인합니다.",
    body: (
      <ul className="space-y-3">
        <li className="rounded-xl border border-white/10 bg-white/5 p-4">
          1. 글로벌 공급망 불안 지속
        </li>
        <li className="rounded-xl border border-white/10 bg-white/5 p-4">
          2. 주요국 기준금리 동결 전망
        </li>
        <li className="rounded-xl border border-white/10 bg-white/5 p-4">
          3. AI 반도체 투자 확대
        </li>
        <li className="rounded-xl border border-white/10 bg-white/5 p-4">
          4. 이상기후 대응 정책 강화
        </li>
      </ul>
    ),
  },
  personalized_issues: {
    title: "사용자 맞춤 이슈",
    description: "사용자 키워드를 기반으로 개인화된 이슈를 표시합니다.",
    body: (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <span className="rounded-full border border-emerald-300/40 bg-emerald-400/15 px-3 py-1 text-xs">
            키워드: 에너지
          </span>
          <span className="rounded-full border border-cyan-300/40 bg-cyan-400/15 px-3 py-1 text-xs">
            키워드: 반도체
          </span>
          <span className="rounded-full border border-indigo-300/40 bg-indigo-400/15 px-3 py-1 text-xs">
            키워드: 금융
          </span>
        </div>
        <ul className="space-y-3">
          <li className="rounded-xl border border-white/10 bg-white/5 p-4">
            개인화 이슈 A: 친환경 에너지 정책 변화
          </li>
          <li className="rounded-xl border border-white/10 bg-white/5 p-4">
            개인화 이슈 B: 글로벌 반도체 밸류체인 재편
          </li>
          <li className="rounded-xl border border-white/10 bg-white/5 p-4">
            개인화 이슈 C: 금리 변동성 확대와 자산 영향
          </li>
        </ul>
      </div>
    ),
  },
  weather: {
    title: "날씨 관련 정보",
    description: "지역별 날씨 요약과 생활 영향 정보를 제공합니다.",
    body: (
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-white/5 p-4">
          <p className="text-sm text-white/70">서울</p>
          <p className="mt-1 text-lg font-semibold">17°C / 흐림</p>
          <p className="mt-1 text-xs text-white/70">미세먼지 보통, 우산 권장</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/5 p-4">
          <p className="text-sm text-white/70">부산</p>
          <p className="mt-1 text-lg font-semibold">19°C / 맑음</p>
          <p className="mt-1 text-xs text-white/70">해안가 강풍 주의</p>
        </div>
      </div>
    ),
  },
};

export function InfoModalHost() {
  const infoModal = useUiStore((state) => state.infoModal);
  const closeInfoModal = useUiStore((state) => state.closeInfoModal);

  if (!infoModal.type) {
    return null;
  }

  const content = INFO_MODAL_CONTENTS[infoModal.type];

  return (
    <InfoModalLayout
      open={infoModal.open}
      title={content.title}
      description={content.description}
      onOpenChange={(open) => {
        if (!open) {
          closeInfoModal();
        }
      }}
    >
      {content.body}
    </InfoModalLayout>
  );
}
