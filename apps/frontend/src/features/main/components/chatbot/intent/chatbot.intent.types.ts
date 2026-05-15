import type {
  IssueData,
  SubIssueData,
} from "@/features/main/components/globe.types";

export type IntentType =
  | "BOT_IDENTITY"
  | "CAPABILITY_HELP"
  | "GREETING"
  | "THANKS"
  | "CLOSE_MODAL"
  | "CLOSE_CHATBOT_PANEL"
  | "MINIMIZE_CHATBOT_PANEL"
  | "LOGOUT"
  | "ENABLE_VOICE_MODE"
  | "DISABLE_VOICE_MODE"
  | "ENABLE_SPEECH_ANSWER"
  | "DISABLE_SPEECH_ANSWER"
  | "REQUEST_MICROPHONE_PERMISSION"
  | "REQUEST_NOTIFICATION_PERMISSION"
  | "READ_TEXT_ALOUD"
  | "CLEAR_CHAT_MESSAGES"
  | "PLAY_RELATED_VIDEO"
  | "SHOW_RELATED_VIDEO_LIST"
  | "MAP_VIEW"
  | "GLOBE_VIEW"
  | "RESET_GLOBE_VIEW"
  | "CURRENT_TIME_VIEW"
  | "SCREEN_CONTEXT"
  | "PERSONAL_ISSUE"
  | "WORLD_TOP_ISSUE"
  | "WEATHER"
  | "ISSUE_QA"
  | "WEATHER_QA"
  | "GENERAL_QA"
  | "COUNTRY_ISSUE_LIST"
  | "COUNTRY_ISSUE_DETAIL"
  | "SUB_ISSUE_LIST"
  | "SUB_ISSUE_DETAIL"
  | "SUB_ISSUE_BACK"
  | "UNKNOWN";

export type CountryCatalogItem = {
  countryId: string;
  countryName: string;
  aliases: string[];
  issues: IssueData[];
};

export type IssueReferenceType = "number" | "title" | "none";

export type IssueMatchResult = {
  issue: IssueData | null;
  issueNumber: number | null;
  referenceType: IssueReferenceType;
  matchedTitle: string | null;
};

type BaseIntent = {
  type: IntentType;
  rawInput: string;
};

export type PersonalIssueIntent = BaseIntent & {
  type: "PERSONAL_ISSUE";
};

export type BotIdentityIntent = BaseIntent & {
  type: "BOT_IDENTITY";
};

export type CapabilityHelpIntent = BaseIntent & {
  type: "CAPABILITY_HELP";
};

export type GreetingIntent = BaseIntent & {
  type: "GREETING";
};

export type ThanksIntent = BaseIntent & {
  type: "THANKS";
};

export type CloseModalIntent = BaseIntent & {
  type: "CLOSE_MODAL";
};

export type CloseChatbotPanelIntent = BaseIntent & {
  type: "CLOSE_CHATBOT_PANEL";
};

export type MinimizeChatbotPanelIntent = BaseIntent & {
  type: "MINIMIZE_CHATBOT_PANEL";
};

export type LogoutIntent = BaseIntent & {
  type: "LOGOUT";
};

export type EnableVoiceModeIntent = BaseIntent & {
  type: "ENABLE_VOICE_MODE";
};

export type DisableVoiceModeIntent = BaseIntent & {
  type: "DISABLE_VOICE_MODE";
};

export type EnableSpeechAnswerIntent = BaseIntent & {
  type: "ENABLE_SPEECH_ANSWER";
};

export type DisableSpeechAnswerIntent = BaseIntent & {
  type: "DISABLE_SPEECH_ANSWER";
};

export type RequestMicrophonePermissionIntent = BaseIntent & {
  type: "REQUEST_MICROPHONE_PERMISSION";
};

export type RequestNotificationPermissionIntent = BaseIntent & {
  type: "REQUEST_NOTIFICATION_PERMISSION";
};

export type ReadTextAloudIntent = BaseIntent & {
  type: "READ_TEXT_ALOUD";
  textToRead: string;
};

export type ClearChatMessagesIntent = BaseIntent & {
  type: "CLEAR_CHAT_MESSAGES";
};

export type PlayRelatedVideoIntent = BaseIntent & {
  type: "PLAY_RELATED_VIDEO";
  playbackMode: "inline" | "modal" | "close-modal";
  videoNumber: number | null;
};

export type ShowRelatedVideoListIntent = BaseIntent & {
  type: "SHOW_RELATED_VIDEO_LIST";
};

export type MapViewIntent = BaseIntent & {
  type: "MAP_VIEW";
};

export type GlobeViewIntent = BaseIntent & {
  type: "GLOBE_VIEW";
};

export type ResetGlobeViewIntent = BaseIntent & {
  type: "RESET_GLOBE_VIEW";
};

export type CurrentTimeViewIntent = BaseIntent & {
  type: "CURRENT_TIME_VIEW";
};

export type ScreenContextIntent = BaseIntent & {
  type: "SCREEN_CONTEXT";
};

export type WorldTopIssueIntent = BaseIntent & {
  type: "WORLD_TOP_ISSUE";
};

export type WeatherIntent = BaseIntent & {
  type: "WEATHER";
  dateKey: string | null;
  dateLabel: string | null;
  locationName: string | null;
  needsLocation: boolean;
};

export type IssueQaIntent = BaseIntent & {
  type: "ISSUE_QA";
  country: CountryCatalogItem | null;
  issue: IssueData | null;
  issueNumber: number | null;
  referenceType: IssueReferenceType;
  requestedIssueName: string | null;
  subIssue: SubIssueData | null;
  targetCountryCode?: string | null;
  targetCountryName?: string | null;
};

export type WeatherQaIntent = BaseIntent & {
  type: "WEATHER_QA";
  comparisonLocationName: string | null;
};

export type GeneralQaIntent = BaseIntent & {
  type: "GENERAL_QA";
};

export type CountryIssueListIntent = BaseIntent & {
  type: "COUNTRY_ISSUE_LIST";
  country: CountryCatalogItem | null;
  candidateCountries: CountryCatalogItem[];
  unsupportedCountryNames: string[];
  dateText: string | null;
};

export type CountryIssueDetailIntent = BaseIntent & {
  type: "COUNTRY_ISSUE_DETAIL";
  country: CountryCatalogItem | null;
  candidateCountries: CountryCatalogItem[];
  unsupportedCountryNames: string[];
  dateText: string | null;
  issue: IssueData | null;
  issueNumber: number | null;
  referenceType: IssueReferenceType;
  requestedIssueName: string | null;
};

export type SubIssueListIntent = BaseIntent & {
  type: "SUB_ISSUE_LIST";
  country: CountryCatalogItem | null;
  issue: IssueData | null;
  issueNumber: number | null;
};

export type SubIssueDetailIntent = BaseIntent & {
  type: "SUB_ISSUE_DETAIL";
  country: CountryCatalogItem | null;
  issue: IssueData | null;
  subIssue: SubIssueData | null;
  issueNumber: number | null;
  subIssueNumber: number | null;
  referenceType: IssueReferenceType;
};

export type SubIssueBackIntent = BaseIntent & {
  type: "SUB_ISSUE_BACK";
  country: CountryCatalogItem | null;
  issue: IssueData | null;
  issueNumber: number | null;
};

export type UnknownIntent = BaseIntent & {
  type: "UNKNOWN";
};

export type ChatIntent =
  | BotIdentityIntent
  | CapabilityHelpIntent
  | GreetingIntent
  | ThanksIntent
  | CloseModalIntent
  | CloseChatbotPanelIntent
  | MinimizeChatbotPanelIntent
  | LogoutIntent
  | EnableVoiceModeIntent
  | DisableVoiceModeIntent
  | EnableSpeechAnswerIntent
  | DisableSpeechAnswerIntent
  | RequestMicrophonePermissionIntent
  | RequestNotificationPermissionIntent
  | ReadTextAloudIntent
  | ClearChatMessagesIntent
  | PlayRelatedVideoIntent
  | ShowRelatedVideoListIntent
  | MapViewIntent
  | GlobeViewIntent
  | ResetGlobeViewIntent
  | CurrentTimeViewIntent
  | ScreenContextIntent
  | PersonalIssueIntent
  | WorldTopIssueIntent
  | WeatherIntent
  | IssueQaIntent
  | WeatherQaIntent
  | GeneralQaIntent
  | CountryIssueListIntent
  | CountryIssueDetailIntent
  | SubIssueListIntent
  | SubIssueDetailIntent
  | SubIssueBackIntent
  | UnknownIntent;

export type DetectChatIntentOptions = {
  activeCountryId?: string | null;
  context?: {
    activePanel?: {
      type:
        | "countryIssues"
        | "issueDetail"
        | "subIssueDetail"
        | "relatedVideo"
        | "chatbot"
        | null;
      isOpen: boolean;
    };
    selectedCountry?: {
      countryId: string;
    };
    selectedIssue?: {
      issueId: string;
    };
    selectedSubIssue?: {
      subIssueId: string;
    };
    lastExecutedAction?: {
      actionId: string;
      params?: Record<string, unknown>;
    };
  };
  previousIntentType?: IntentType | null;
  previousWeatherLocationName?: string | null;
  countryCatalog: CountryCatalogItem[];
  countryCatalogById: Map<string, CountryCatalogItem>;
};

export type ChatIntentDetector = {
  detect: (input: string, options: DetectChatIntentOptions) => ChatIntent;
};
