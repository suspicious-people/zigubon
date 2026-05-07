import type { ChatbotReply } from "@/features/main/components/chatbot/core/chatbot.types";
import type {
  ActiveModal,
} from "@/store/ui-store";
import type { UseChatbotIntentRunnerOptions } from "@/features/main/components/chatbot/hooks/useChatbotIntentRunner";
export function buildScreenContextReply(
  options: Pick<
    UseChatbotIntentRunnerOptions,
    | "activeModal"
    | "countryCatalogById"
    | "infoModal"
    | "lastWeather"
    | "mapDisplayMode"
    | "mapViewContext"
    | "rightPanel"
  >,
): ChatbotReply {
  const infoModalReply = buildInfoModalScreenContextReply(options);
  if (infoModalReply) {
    return infoModalReply;
  }

  const activeModalReply = buildActiveModalScreenContextReply(
    options.activeModal,
  );
  if (activeModalReply) {
    return activeModalReply;
  }

  const issuePanelReply = buildIssuePanelScreenContextReply(options);
  if (issuePanelReply) {
    return issuePanelReply;
  }

  if (options.mapDisplayMode === "map") {
    const selectedPlace = options.mapViewContext.selectedPlace;
    if (selectedPlace) {
      const placeLabel =
        selectedPlace.name || selectedPlace.address || "선택한 장소";
      const addressText =
        selectedPlace.address && selectedPlace.address !== placeLabel
          ? `\n\n위치: ${selectedPlace.address}`
          : "";

      return {
        text: `이건 "${placeLabel}" 주변을 보는 Google 지도 화면입니다.${addressText}\n\n장소 위치를 기준으로 지도를 보고 있고, 여기 날씨나 주변 맥락을 이어서 물어볼 수 있는 상태예요.`,
        speechText: `${placeLabel} 주변을 보는 Google 지도 화면입니다.`,
      };
    }

    if (options.mapViewContext.countryName) {
      return {
        text: `이건 ${options.mapViewContext.countryName} 주변을 보는 Google 지도 화면입니다.\n\n국가나 지역을 기준으로 지구본과 지도를 탐색하고, 이슈나 날씨 질문으로 이어갈 수 있는 상태예요.`,
        speechText: `${options.mapViewContext.countryName} 주변을 보는 Google 지도 화면입니다.`,
      };
    }

    const centerText = options.mapViewContext.center
      ? `\n\n중심 좌표: lat ${options.mapViewContext.center.lat.toFixed(4)} / lng ${options.mapViewContext.center.lng.toFixed(4)}`
      : "";

    return {
      text: `이건 현재 지구본 중심을 Google 지도 위에 띄운 화면입니다.${centerText}\n\n지도는 지구본에서 보던 위치와 동기화되어 있고, 주변 날씨나 장소 맥락을 이어서 물어볼 수 있어요.`,
      speechText: "현재 지구본 중심을 Google 지도 위에 띄운 화면입니다.",
    };
  }

  return {
    text: "이건 지구본 기반 메인 화면입니다.\n\n국가를 선택하면 국가별 이슈를 볼 수 있고, 장소나 날씨를 물으면 지도와 날씨 화면으로 이어지는 기본 탐색 화면이에요.",
    speechText: "지구본 기반 메인 화면입니다.",
  };
}

export function buildInfoModalScreenContextReply(
  options: Pick<UseChatbotIntentRunnerOptions, "infoModal" | "lastWeather">,
): ChatbotReply | null {
  if (!options.infoModal.open || !options.infoModal.type) {
    return null;
  }

  if (options.infoModal.type === "weather") {
    const locationName =
      options.infoModal.payload?.weatherLocationName?.trim() ||
      options.infoModal.payload?.weatherResolvedLocation?.name ||
      options.infoModal.payload?.weatherResolvedLocation?.country ||
      options.lastWeather?.locationName ||
      null;
    const summaryText = options.lastWeather?.summaryText?.trim();

    if (!locationName) {
      return {
        text: "이건 날씨 확인 화면입니다.\n\n지역을 검색해서 오늘 날씨, 기온, 강수, 바람 같은 정보를 확인하는 화면이에요.",
        speechText: "날씨 확인 화면입니다.",
      };
    }

    return {
      text: `이건 ${locationName}의 날씨 화면입니다.\n\n오늘 날씨, 기온, 강수, 바람 같은 정보를 확인하는 화면이에요.${summaryText ? `\n\n최근 조회 요약: ${summaryText}` : ""}`,
      speechText: `${locationName}의 날씨 화면입니다.`,
    };
  }

  if (options.infoModal.type === "world_top_issues") {
    return {
      text: "이건 주요 글로벌 이슈 화면입니다.\n\n전세계에서 지금 크게 볼 만한 이슈를 모아서 보여주는 화면이에요. 각 항목을 선택하면 관련 국가와 이슈 흐름을 더 자세히 볼 수 있습니다.",
      speechText: "주요 글로벌 이슈 화면입니다.",
    };
  }

  if (options.infoModal.type === "personalized_issues") {
    return {
      text: "이건 맞춤 이슈 화면입니다.\n\n사용자의 관심사와 관련도가 높은 이슈를 모아서 보여주는 화면이에요. 여기서 선택한 이슈를 기준으로 배경이나 영향도 이어서 물어볼 수 있습니다.",
      speechText: "맞춤 이슈 화면입니다.",
    };
  }

  return null;
}

export function buildActiveModalScreenContextReply(
  activeModal: ActiveModal,
): ChatbotReply | null {
  if (activeModal === "none") {
    return null;
  }

  if (activeModal === "login") {
    return {
      text: "이건 로그인 화면입니다.\n\n계정으로 접속해서 맞춤 이슈나 개인 설정을 사용할 수 있게 하는 화면이에요.",
      speechText: "로그인 화면입니다.",
    };
  }

  if (activeModal === "mypage") {
    return {
      text: "이건 마이페이지 화면입니다.\n\n계정 정보와 사용자 설정을 확인하거나 관리하는 화면이에요.",
      speechText: "마이페이지 화면입니다.",
    };
  }

  return {
    text: "이건 회원가입 화면입니다.\n\n서비스 사용을 위한 계정 정보를 입력하고 가입 절차를 진행하는 화면이에요.",
    speechText: "회원가입 화면입니다.",
  };
}

export function buildIssuePanelScreenContextReply(
  options: Pick<
    UseChatbotIntentRunnerOptions,
    "countryCatalogById" | "rightPanel"
  >,
): ChatbotReply | null {
  const countryId = options.rightPanel.countryId;
  if (!countryId) {
    return null;
  }

  const country = options.countryCatalogById.get(countryId);
  if (!country) {
    return null;
  }

  const issue = options.rightPanel.issueId
    ? (country.issues.find(
        (candidate) => candidate.id === options.rightPanel.issueId,
      ) ?? null)
    : null;
  const subIssue =
    issue && options.rightPanel.subIssueId
      ? (issue.subIssues.find(
          (candidate) => candidate.id === options.rightPanel.subIssueId,
        ) ?? null)
      : null;

  if (issue && subIssue) {
    return {
      text: `이건 ${country.countryName}의 "${issue.title}" 이슈 안에 있는 "${subIssue.title}" 하위 이슈 상세 화면입니다.\n\n${subIssue.detail}`,
      speechText: `${issue.title}의 ${subIssue.title} 하위 이슈 상세 화면입니다.`,
    };
  }

  if (issue) {
    return {
      text: `이건 ${country.countryName}의 "${issue.title}" 이슈 상세 화면입니다.\n\n${issue.summary}`,
      speechText: `${country.countryName}의 ${issue.title} 이슈 상세 화면입니다.`,
    };
  }

  const issuePreview = country.issues
    .slice(0, 3)
    .map((candidate, index) => `${index + 1}. ${candidate.title}`)
    .join("\n");

  return {
    text: `이건 ${country.countryName}의 주요 이슈 목록 화면입니다.\n\n현재 이 나라와 관련된 주요 이슈를 훑어보는 화면이에요.${issuePreview ? `\n\n상단 이슈 예시:\n${issuePreview}` : ""}`,
    speechText: `${country.countryName}의 주요 이슈 목록 화면입니다.`,
  };
}
