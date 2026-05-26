import type { LlmIntentAction } from "@/features/main/components/chatbot/ai/chatbot.ai.types";
import type { ChatbotContext } from "@/features/main/components/chatbot/core/chatbot.context";
import type {
  ChatIntent,
  CountryCatalogItem,
  IssueQaMode,
} from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import { resolveWeatherDateRequest } from "@/features/weather/date-utils";

const ISSUE_BACKGROUND_REQUEST_REGEX = /(배경|원인|왜|이유|전개|일어난)/;
const ISSUE_VIDEO_REQUEST_REGEX = /(영상|동영상|비디오|유튜브|youtube)/i;
const ISSUE_PERSPECTIVE_REQUEST_REGEX =
  /(반응|관점|시각|입장|대응|어떻게\s*(봐|보는|생각)|에서는|에선)/;
const ISSUE_PERSONALIZED_REQUEST_REGEX =
  /((나|내|나에게|내게|나한테|사용자|개인|맞춤).*(영향|입장|관점|맞춤\s*요약|요약|해석|의미|중요|관련)|(영향|입장|관점|맞춤\s*요약|요약).*(나|내|나에게|내게|나한테|사용자|개인|맞춤))/;

function getIssueQaMode(input: string): IssueQaMode {
  if (ISSUE_PERSONALIZED_REQUEST_REGEX.test(input)) return "personalized";
  if (ISSUE_VIDEO_REQUEST_REGEX.test(input)) return "video";
  if (ISSUE_PERSPECTIVE_REQUEST_REGEX.test(input)) return "perspective";
  if (ISSUE_BACKGROUND_REQUEST_REGEX.test(input)) return "background";
  return "summary";
}

export function toLlmChatbotContext(context: ChatbotContext) {
  return {
    selected_country_id: context.selectedCountry?.countryId ?? null,
    selected_issue_id: context.selectedIssue?.issueId ?? null,
    selected_sub_issue_id: context.selectedSubIssue?.subIssueId ?? null,
    current_date: context.currentDate ?? null,
    current_date_time: context.currentDateTime ?? null,
    active_modal_type: context.activeModal?.type ?? null,
    active_panel_type: context.activePanel?.type ?? null,
    visible_issue_list:
      context.visibleIssueList?.map((issue) => ({
        index: issue.index,
        issue_id: issue.issueId,
        title_ko: issue.titleKo,
        country_id: issue.countryId,
      })) ?? [],
    visible_sub_issue_list:
      context.visibleSubIssueList?.map((subIssue) => ({
        index: subIssue.index,
        sub_issue_id: subIssue.subIssueId,
        title_ko: subIssue.titleKo,
        parent_issue_id: subIssue.parentIssueId,
      })) ?? [],
  };
}

export function toChatIntentFromLlmAction(
  action: LlmIntentAction,
  params: {
    context: ChatbotContext;
    countryCatalogById: Map<string, CountryCatalogItem>;
  },
): ChatIntent {
  const rawInput = action.raw_segment.trim();
  const resolveCountry = () => {
    const countryId =
      action.params.country_id ??
      params.context.selectedCountry?.countryId ??
      null;
    return countryId
      ? (params.countryCatalogById.get(countryId) ?? null)
      : null;
  };
  const resolveIssue = (
    country: CountryCatalogItem | null,
  ): {
    issue: CountryCatalogItem["issues"][number] | null;
    issueNumber: number | null;
  } => {
    if (!country) {
      return {
        issue: null,
        issueNumber: null,
      };
    }

    const issueId = action.params.issue_id;
    const issueIndex =
      issueId !== undefined && issueId !== null
        ? country.issues.findIndex((issue) => issue.id === issueId)
        : action.params.issue_number !== null
          ? action.params.issue_number - 1
          : params.context.selectedIssue?.issueId
            ? country.issues.findIndex(
                (issue) => issue.id === params.context.selectedIssue?.issueId,
              )
            : -1;
    const issue = issueIndex >= 0 ? (country.issues[issueIndex] ?? null) : null;

    return {
      issue,
      issueNumber: issue ? issueIndex + 1 : null,
    };
  };

  if (action.intent === "PERSONAL_ISSUE") {
    return {
      type: "PERSONAL_ISSUE",
      rawInput,
    };
  }

  if (action.intent === "GREETING") {
    return {
      type: "GREETING",
      rawInput,
    };
  }

  if (action.intent === "THANKS") {
    return {
      type: "THANKS",
      rawInput,
    };
  }

  if (action.intent === "CLOSE_CHATBOT_PANEL") {
    return {
      type: "CLOSE_CHATBOT_PANEL",
      rawInput,
    };
  }

  if (action.intent === "MINIMIZE_CHATBOT_PANEL") {
    return {
      type: "MINIMIZE_CHATBOT_PANEL",
      rawInput,
    };
  }

  if (action.intent === "ENABLE_VOICE_MODE") {
    return {
      type: "ENABLE_VOICE_MODE",
      rawInput,
    };
  }

  if (action.intent === "DISABLE_VOICE_MODE") {
    return {
      type: "DISABLE_VOICE_MODE",
      rawInput,
    };
  }

  if (action.intent === "ENABLE_SPEECH_ANSWER") {
    return {
      type: "ENABLE_SPEECH_ANSWER",
      rawInput,
    };
  }

  if (action.intent === "DISABLE_SPEECH_ANSWER") {
    return {
      type: "DISABLE_SPEECH_ANSWER",
      rawInput,
    };
  }

  if (action.intent === "REQUEST_MICROPHONE_PERMISSION") {
    return {
      type: "REQUEST_MICROPHONE_PERMISSION",
      rawInput,
    };
  }

  if (action.intent === "REQUEST_NOTIFICATION_PERMISSION") {
    return {
      type: "REQUEST_NOTIFICATION_PERMISSION",
      rawInput,
    };
  }

  if (action.intent === "READ_TEXT_ALOUD") {
    return {
      type: "READ_TEXT_ALOUD",
      rawInput,
      textToRead: action.params.text_to_read?.trim() || rawInput,
    };
  }

  if (action.intent === "WEATHER") {
    const locationName = action.params.location_name?.trim() || null;
    const weatherDateRequest = resolveWeatherDateRequest(rawInput);
    return {
      type: "WEATHER",
      rawInput,
      dateKey: weatherDateRequest?.dateKey ?? null,
      dateLabel: weatherDateRequest?.label ?? null,
      locationName,
      needsLocation: locationName === null,
    };
  }

  if (action.intent === "ISSUE_QA") {
    const country = resolveCountry();
    const { issue, issueNumber } = resolveIssue(country);
    const subIssueId = action.params.sub_issue_id;
    const subIssueIndex =
      subIssueId !== undefined && subIssueId !== null
        ? (issue?.subIssues.findIndex(
            (subIssue) => subIssue.id === subIssueId,
          ) ?? -1)
        : params.context.selectedSubIssue?.subIssueId
          ? (issue?.subIssues.findIndex(
              (subIssue) =>
                subIssue.id === params.context.selectedSubIssue?.subIssueId,
            ) ?? -1)
          : -1;
    const subIssue =
      subIssueIndex >= 0 ? (issue?.subIssues[subIssueIndex] ?? null) : null;

    return {
      type: "ISSUE_QA",
      rawInput,
      country,
      issue,
      issueNumber: issueNumber ?? action.params.issue_number ?? null,
      qaMode: getIssueQaMode(rawInput),
      referenceType:
        issueNumber !== null || action.params.issue_number !== null
          ? "number"
          : issue
            ? "title"
            : "none",
      requestedIssueName: null,
      subIssue,
    };
  }

  if (action.intent === "WEATHER_QA") {
    return {
      type: "WEATHER_QA",
      rawInput,
      comparisonLocationName: action.params.location_name?.trim() || null,
    };
  }

  if (action.intent === "GENERAL_QA") {
    return {
      type: "GENERAL_QA",
      rawInput,
    };
  }

  if (action.intent === "COUNTRY_ISSUE_LIST") {
    return {
      type: "COUNTRY_ISSUE_LIST",
      rawInput,
      country: resolveCountry(),
      candidateCountries: [],
      unsupportedCountryNames: [],
      dateText: action.params.date_text?.trim() || null,
    };
  }

  if (action.intent === "COUNTRY_ISSUE_DETAIL") {
    if (!action.params.issue_id && action.params.issue_number === null) {
      return {
        type: "COUNTRY_ISSUE_LIST",
        rawInput,
        country: resolveCountry(),
        candidateCountries: [],
        unsupportedCountryNames: [],
        dateText: action.params.date_text?.trim() || null,
      };
    }

    const country = resolveCountry();
    const { issue, issueNumber } = resolveIssue(country);
    return {
      type: "COUNTRY_ISSUE_DETAIL",
      rawInput,
      country,
      candidateCountries: [],
      unsupportedCountryNames: [],
      dateText: action.params.date_text?.trim() || null,
      issue,
      issueNumber,
      referenceType:
        action.params.issue_id || action.params.issue_number
          ? "number"
          : "none",
      requestedIssueName: null,
    };
  }

  if (action.intent === "SUB_ISSUE_LIST") {
    const country = resolveCountry();
    const { issue, issueNumber } = resolveIssue(country);
    return {
      type: "SUB_ISSUE_LIST",
      rawInput,
      country,
      issue,
      issueNumber,
    };
  }

  if (action.intent === "SUB_ISSUE_DETAIL") {
    const country = resolveCountry();
    const { issue, issueNumber } = resolveIssue(country);
    const subIssueId = action.params.sub_issue_id;
    const subIssueIndex =
      subIssueId !== undefined && subIssueId !== null
        ? (issue?.subIssues.findIndex(
            (subIssue) => subIssue.id === subIssueId,
          ) ?? -1)
        : action.params.sub_issue_number !== null
          ? action.params.sub_issue_number - 1
          : params.context.selectedSubIssue?.subIssueId
            ? (issue?.subIssues.findIndex(
                (subIssue) =>
                  subIssue.id === params.context.selectedSubIssue?.subIssueId,
              ) ?? -1)
            : -1;
    const subIssue =
      subIssueIndex >= 0 ? (issue?.subIssues[subIssueIndex] ?? null) : null;

    return {
      type: "SUB_ISSUE_DETAIL",
      rawInput,
      country,
      issue,
      issueNumber,
      subIssue,
      subIssueNumber: subIssue ? subIssueIndex + 1 : null,
      referenceType:
        action.params.sub_issue_id || action.params.sub_issue_number
          ? "number"
          : "none",
    };
  }

  if (action.intent === "RESET_GLOBE_VIEW") {
    return {
      type: "RESET_GLOBE_VIEW",
      rawInput,
    };
  }

  if (action.intent === "CURRENT_TIME_VIEW") {
    return {
      type: "CURRENT_TIME_VIEW",
      rawInput,
    };
  }

  return {
    type: "UNKNOWN",
    rawInput,
  };
}

export function isIssueOverrideNeeded(rawInput: string, intent: ChatIntent) {
  return (
    intent.type === "WEATHER" &&
    /(이슈|목록|브리핑|현황|소식|뉴스|토픽|정세|국제\s*정세|정치|외교|안보|경제\s*동향|국채|수급|영향|전망|배경|원인|issue|정보)/i.test(
      rawInput,
    )
  );
}
