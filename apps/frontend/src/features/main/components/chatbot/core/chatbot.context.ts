import type { CountryCatalogItem } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import type { WeatherLocation } from "@/features/weather/types";
import type {
  ActiveModal,
  InfoModalState,
  RightPanelState,
} from "@/store/ui-store";

export type ChatbotSelectedCountryContext = {
  countryId: string;
  isoCode: string;
  nameKo: string;
};

export type ChatbotSelectedIssueContext = {
  issueId: string;
  titleKo: string;
  index?: number;
};

export type ChatbotSelectedSubIssueContext = {
  subIssueId: string;
  titleKo: string;
  index?: number;
  parentIssueId: string;
};

export type ChatbotActiveModalContext = {
  type:
    | "login"
    | "signup_step1"
    | "signup_step2"
    | "signup_step3"
    | "profile"
    | "myPage"
    | "weather"
    | "worldTopIssues"
    | "personalizedIssues"
    | null;
  isOpen: boolean;
};

export type ChatbotActivePanelContext = {
  type:
    | "countryIssues"
    | "issueDetail"
    | "subIssueDetail"
    | "relatedVideo"
    | "chatbot"
    | null;
  isOpen: boolean;
};

export type ChatbotVisibleIssueContext = {
  index: number;
  issueId: string;
  titleKo: string;
  countryId: string;
};

export type ChatbotVisibleSubIssueContext = {
  index: number;
  subIssueId: string;
  titleKo: string;
  parentIssueId: string;
};

export type ChatbotExecutedActionContext = {
  actionId: string;
  params?: Record<string, unknown>;
  executedAt: string;
};

export type ChatbotRecentWeatherContext = {
  locationName: string;
  query?: string | null;
  location: WeatherLocation;
  summaryText?: string | null;
  viewedAt: string;
};

export type ChatbotContext = {
  selectedCountry?: ChatbotSelectedCountryContext;
  selectedIssue?: ChatbotSelectedIssueContext;
  selectedSubIssue?: ChatbotSelectedSubIssueContext;
  lastWeather?: ChatbotRecentWeatherContext;
  currentDate?: string;
  currentDateTime?: string;
  activeModal?: ChatbotActiveModalContext;
  activePanel?: ChatbotActivePanelContext;
  visibleIssueList?: ChatbotVisibleIssueContext[];
  visibleSubIssueList?: ChatbotVisibleSubIssueContext[];
  lastExecutedAction?: ChatbotExecutedActionContext;
};

type BuildChatbotContextOptions = {
  activeCountryId?: string | null;
  activeModal: ActiveModal;
  chatbotPanelOpen: boolean;
  countryCatalog: CountryCatalogItem[];
  infoModal: InfoModalState;
  lastExecutedAction?: ChatbotExecutedActionContext | null;
  lastWeather?: ChatbotRecentWeatherContext | null;
  relatedVideoPlaybackOpen?: boolean;
  rightPanel: RightPanelState;
  selectedDateIso?: string | null;
  selectedDateTimeIso?: string | null;
};

const INFO_MODAL_CONTEXT_TYPE = {
  personalized_issues: "personalizedIssues",
  weather: "weather",
  world_top_issues: "worldTopIssues",
} as const;

function resolveCountryId(options: BuildChatbotContextOptions) {
  return options.rightPanel.countryId ?? options.activeCountryId ?? null;
}

function buildActiveModalContext(
  activeModal: ActiveModal,
  infoModal: InfoModalState,
): ChatbotActiveModalContext {
  if (infoModal.open && infoModal.type) {
    return {
      type: INFO_MODAL_CONTEXT_TYPE[infoModal.type],
      isOpen: true,
    };
  }

  if (activeModal === "none") {
    return {
      type: null,
      isOpen: false,
    };
  }

  return {
    type: activeModal === "mypage" ? "myPage" : activeModal,
    isOpen: true,
  };
}

function buildActivePanelContext(
  rightPanel: RightPanelState,
  chatbotPanelOpen: boolean,
  relatedVideoPlaybackOpen: boolean,
): ChatbotActivePanelContext {
  if (relatedVideoPlaybackOpen) {
    return {
      type: "relatedVideo",
      isOpen: true,
    };
  }

  if (rightPanel.open && rightPanel.subIssueId) {
    return {
      type: "subIssueDetail",
      isOpen: true,
    };
  }

  if (rightPanel.open && rightPanel.issueId) {
    return {
      type: "issueDetail",
      isOpen: true,
    };
  }

  if (rightPanel.countryId) {
    return {
      type: "countryIssues",
      isOpen: rightPanel.open,
    };
  }

  if (chatbotPanelOpen) {
    return {
      type: "chatbot",
      isOpen: true,
    };
  }

  return {
    type: null,
    isOpen: false,
  };
}

export function buildChatbotContext(
  options: BuildChatbotContextOptions,
): ChatbotContext {
  const countryId = resolveCountryId(options);
  const selectedCountry = countryId
    ? options.countryCatalog.find((country) => country.countryId === countryId)
    : null;
  const visibleIssueList = selectedCountry
    ? selectedCountry.issues.slice(0, 10).map((issue, index) => ({
        index: index + 1,
        issueId: issue.id,
        titleKo: issue.title,
        countryId: selectedCountry.countryId,
      }))
    : [];
  const selectedIssueIndex = options.rightPanel.issueId
    ? (selectedCountry?.issues.findIndex(
        (issue) => issue.id === options.rightPanel.issueId,
      ) ?? -1)
    : -1;
  const selectedIssue =
    selectedIssueIndex >= 0 && selectedCountry
      ? selectedCountry.issues[selectedIssueIndex]
      : null;
  const visibleSubIssueList = selectedIssue
    ? selectedIssue.subIssues.map((subIssue, index) => ({
        index: index + 1,
        subIssueId: subIssue.id,
        titleKo: subIssue.title,
        parentIssueId: selectedIssue.id,
      }))
    : [];
  const selectedSubIssueIndex = options.rightPanel.subIssueId
    ? (selectedIssue?.subIssues.findIndex(
        (subIssue) => subIssue.id === options.rightPanel.subIssueId,
      ) ?? -1)
    : -1;
  const selectedSubIssue =
    selectedSubIssueIndex >= 0 && selectedIssue
      ? selectedIssue.subIssues[selectedSubIssueIndex]
      : null;

  return {
    selectedCountry: selectedCountry
      ? {
          countryId: selectedCountry.countryId,
          isoCode: selectedCountry.countryId,
          nameKo: selectedCountry.countryName,
        }
      : undefined,
    selectedIssue: selectedIssue
      ? {
          issueId: selectedIssue.id,
          titleKo: selectedIssue.title,
          index: selectedIssueIndex + 1,
        }
      : undefined,
    selectedSubIssue: selectedSubIssue
      ? {
          subIssueId: selectedSubIssue.id,
          titleKo: selectedSubIssue.title,
          index: selectedSubIssueIndex + 1,
          parentIssueId: selectedIssue?.id ?? "",
        }
      : undefined,
    lastWeather: options.lastWeather ?? undefined,
    currentDate: options.selectedDateIso ?? undefined,
    currentDateTime: options.selectedDateTimeIso ?? undefined,
    activeModal: buildActiveModalContext(
      options.activeModal,
      options.infoModal,
    ),
    activePanel: buildActivePanelContext(
      options.rightPanel,
      options.chatbotPanelOpen,
      Boolean(options.relatedVideoPlaybackOpen),
    ),
    visibleIssueList:
      visibleIssueList.length > 0 ? visibleIssueList : undefined,
    visibleSubIssueList:
      visibleSubIssueList.length > 0 ? visibleSubIssueList : undefined,
    lastExecutedAction: options.lastExecutedAction ?? undefined,
  };
}
