import type { InfoModalPayload, InfoModalType } from "@/store/ui-store";
import type { WeatherLocation } from "@/features/weather/types";

export type ChatInputSource = "TEXT" | "VOICE";

export type ChatbotRequest = {
  message: string;
  source: ChatInputSource;
};

export type ChatbotConfirmationDecision = "confirm" | "cancel";

export type ChatAction =
  | {
      kind: "info-modal";
      label: string;
      infoModalType: InfoModalType;
      infoModalPayload?: InfoModalPayload;
    }
  | {
      kind: "follow-up-intent";
      label: string;
      inputText: string;
    }
  | {
      kind: "weather-location-select";
      dateKey?: string | null;
      dateLabel?: string | null;
      label: string;
      query: string;
      location: WeatherLocation;
    }
  | {
      kind: "issue-focus";
      label: string;
      countryId: string;
      countryName: string;
      issueId: string;
      issueTitle: string;
    }
  | {
      kind: "subissue-focus";
      label: string;
      countryId: string;
      countryName: string;
      issueId: string;
      issueTitle: string;
      subIssueId: string;
      subIssueTitle: string;
    }
  | {
      kind: "confirmation-response";
      label: string;
      confirmationId: string;
      decision: ChatbotConfirmationDecision;
    };

export type ChatExampleCard = {
  title: string;
  description: string;
  examples: Array<{
    label: string;
    inputText: string;
  }>;
};

export type ChatRelatedVideo = {
  videoId: string;
  title: string;
  channelTitle: string;
  description?: string | null;
  publishedAt?: string | null;
  thumbnailUrl?: string | null;
  url: string;
  embedUrl: string;
  relevanceScore: number;
  reason: string;
};

export type ChatRelatedVideoPlaybackRequest = {
  messageId?: string;
  mode?: "inline" | "modal" | "list" | "close-modal";
  requestId: number;
  videoId?: string;
};

export type ChatRelatedVideoPlaybackState = {
  isModalOpen: boolean;
  requestId: number;
};

export type ChatDinnerMenuEasterEgg = {
  type: "dinner-menu";
  menus: string[];
  selectedMenu: string;
};

export type ChatMessage = {
  id: string;
  role: "bot" | "user";
  text: string;
  status?: "typing";
  speechText?: string;
  actions?: ChatAction[];
  easterEgg?: ChatDinnerMenuEasterEgg;
  exampleCards?: ChatExampleCard[];
  relatedVideos?: ChatRelatedVideo[];
  source?: ChatInputSource;
};

export type ChatbotReply = Pick<
  ChatMessage,
  | "text"
  | "actions"
  | "easterEgg"
  | "exampleCards"
  | "relatedVideos"
  | "speechText"
>;

export type ChatbotRunResult = {
  botReply: ChatbotReply;
  forceSpeech?: boolean;
  handled: boolean;
  relatedVideoPlayback?: {
    mode?: "inline" | "modal" | "list" | "close-modal";
    videoId?: string;
  };
  resetMessagesBeforeAppend?: boolean;
};
