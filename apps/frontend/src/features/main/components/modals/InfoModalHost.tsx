"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { InfoModalType } from "@/store/ui-store";
import { useUiStore } from "@/store/ui-store";
import { InfoModalLayout } from "@/features/main/components/modals/InfoModalLayout";
import PersonalizedIssuesModalContent from "@/features/main/components/modals/personalized-issues/PersonalizedIssuesModalContent";
import type { PersonalizedIssue } from "@/features/main/components/modals/personalized-issues/personalized-issues.types";
import WeatherModalContent from "@/features/main/components/modals/weather/WeatherModalContent";

type InfoModalContent = {
  title: string;
  description: string;
  body: ReactNode;
};

const INFO_MODAL_CONTENTS: Record<InfoModalType, InfoModalContent> = {
  personalized_issues: {
    title: "사용자 맞춤 이슈",
    description: "사용자 정보를 반영해 관련 이슈를 추천해드립니다.",
    body: null,
  },
  weather: {
    title: "날씨 정보",
    description: "",
    body: null,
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
      pipelineRunId: issue.pipelineRunId,
    });
    router.push("/main");
  };

  if (!infoModal.type) {
    return null;
  }

  const content = INFO_MODAL_CONTENTS[infoModal.type];
  const isWeatherWithoutSearch =
    infoModal.type === "weather" &&
    Boolean(infoModal.payload?.weatherHideSearch);
  const body = (() => {
    if (infoModal.type === "personalized_issues") {
      return (
        <PersonalizedIssuesModalContent
          onIssueClick={handlePersonalizedIssueClick}
        />
      );
    }

    if (infoModal.type === "weather") {
      return (
        <WeatherModalContent
          initialDateKey={infoModal.payload?.weatherSelectedDateKey ?? null}
          initialQuery={infoModal.payload?.weatherLocationName ?? ""}
          initialLocation={infoModal.payload?.weatherResolvedLocation ?? null}
          hideSearch={infoModal.payload?.weatherHideSearch ?? false}
        />
      );
    }

    return content.body;
  })();

  return (
    <InfoModalLayout
      open={infoModal.open}
      title={content.title}
      description={content.description}
      variant={
        infoModal.type === "weather"
          ? "weather"
          : infoModal.type === "personalized_issues"
            ? "fresh"
            : "default"
      }
      bodyScrollable={!isWeatherWithoutSearch}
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
