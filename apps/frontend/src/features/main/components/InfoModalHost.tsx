"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { InfoModalType } from "@/store/ui-store";
import { useUiStore } from "@/store/ui-store";
import { InfoModalLayout } from "@/features/main/components/InfoModalLayout";
import PersonalizedIssuesModalContent from "@/features/main/components/personalized-issues/PersonalizedIssuesModalContent";
import type { PersonalizedIssue } from "@/features/main/components/personalized-issues/personalized-issues.types";
import WorldTopIssuesModalContent from "@/features/main/components/world-top-issues/WorldTopIssuesModalContent";
import type { WorldTopIssue } from "@/features/main/components/world-top-issues/world-top-issues.types";

type InfoModalContent = {
  title: string;
  description: string;
  body: ReactNode;
};

const INFO_MODAL_CONTENTS: Record<InfoModalType, InfoModalContent> = {
  world_top_issues: {
    title: "세계 Top 이슈 목록",
    description:
      "전 세계에서 주목도가 높은 핵심 이슈입니다. 현재는 목업 데이터로 화면을 제공합니다.",
    body: null,
  },
  personalized_issues: {
    title: "사용자 맞춤 이슈",
    description:
      "사용자 관심사를 반영한 이슈 목록입니다. 현재는 목업 데이터로 화면을 제공합니다.",
    body: null,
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
  const router = useRouter();
  const infoModal = useUiStore((state) => state.infoModal);
  const closeInfoModal = useUiStore((state) => state.closeInfoModal);
  const requestIssueFocus = useUiStore((state) => state.requestIssueFocus);

  const handlePersonalizedIssueClick = (issue: PersonalizedIssue) => {
    closeInfoModal();
    requestIssueFocus({
      countryId: issue.country.code,
      issueId: issue.id,
    });
    router.push("/main");
  };

  const handleWorldTopIssueClick = (issue: WorldTopIssue) => {
    closeInfoModal();
    requestIssueFocus({
      countryId: issue.primaryCountry.code,
      issueId: issue.id,
    });
    router.push("/main");
  };

  if (!infoModal.type) {
    return null;
  }

  const content = INFO_MODAL_CONTENTS[infoModal.type];
  const body = (() => {
    if (infoModal.type === "personalized_issues") {
      return (
        <PersonalizedIssuesModalContent
          onIssueClick={handlePersonalizedIssueClick}
        />
      );
    }

    if (infoModal.type === "world_top_issues") {
      return <WorldTopIssuesModalContent onIssueClick={handleWorldTopIssueClick} />;
    }

    return content.body;
  })();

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
      {body}
    </InfoModalLayout>
  );
}
