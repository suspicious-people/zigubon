import type {
  ChatIntent,
  ChatIntentDetector,
  DetectChatIntentOptions,
} from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import {
  hasSubIssueIntent,
  parseOrdinalIndex,
} from "@/features/main/components/chatbot/intent/chatbot.reference-resolver";
import { detectCommandIntent } from "@/features/main/components/chatbot/intent/chatbot.intent.command";
import {
  getCountryFromContext,
  resolveCountriesFromInput,
  resolveCountryFromInput,
} from "@/features/main/components/chatbot/intent/chatbot.intent.country";
import {
  extractIssueDateText,
  extractUnsupportedCountryNamesFromIssueRequest,
  getExplicitIssueReference,
  getSelectedIssueFromContext,
  getSelectedSubIssueFromContext,
  hasExplicitIssueIntent,
  hasIssueContextIntent,
  hasSubIssueNavigationContext,
  isBareCountryIssueListRequest,
  isIssueCapabilityQuestion,
  isIssueListIntent,
  isIssueQaQuestion,
  isSubIssueBackIntent,
  isSubIssueDetailReference,
  resolveIssueByTitleAcrossCountries,
  resolveIssueFromInput,
  shouldResolveBareOrdinalAsSubIssue,
} from "@/features/main/components/chatbot/intent/chatbot.intent.issue";
import {
  extractWeatherLocation,
  extractWeatherLocationFromFollowUp,
  extractWeatherQaComparisonLocation,
  hasWeatherDateReference,
  isWeatherIntent,
  isWeatherQaQuestion,
} from "@/features/main/components/chatbot/intent/chatbot.intent.weather";
import { resolveWeatherDateRequest } from "@/features/weather/date-utils";
import {
  GENERAL_QA_TRIGGER_REGEX,
  LIVE_OR_FINANCE_QA_REGEX,
  PERSONAL_ISSUE_REGEX,
  SCREEN_CONTEXT_REGEX,
  WORLD_TOP_ISSUE_REGEX,
} from "@/features/main/components/chatbot/intent/chatbot.intent.regex";

export { isIssueCapabilityQuestion } from "@/features/main/components/chatbot/intent/chatbot.intent.issue";

function isScreenContextIntent(input: string) {
  return SCREEN_CONTEXT_REGEX.test(input.trim());
}

function isPersonalIssueIntent(input: string) {
  return PERSONAL_ISSUE_REGEX.test(input);
}

function isWorldTopIssueIntent(input: string) {
  return WORLD_TOP_ISSUE_REGEX.test(input);
}

function isGeneralQaQuestion(input: string) {
  return (
    GENERAL_QA_TRIGGER_REGEX.test(input) &&
    !LIVE_OR_FINANCE_QA_REGEX.test(input)
  );
}

export function detectChatIntent(
  input: string,
  options: DetectChatIntentOptions,
): ChatIntent {
  const trimmedInput = input.trim();
  const resolvedCountries = resolveCountriesFromInput(
    trimmedInput,
    options.countryCatalog,
  );
  const hasMultipleResolvedCountries = resolvedCountries.length >= 2;
  const resolvedCountry = resolvedCountries[0] ?? null;
  const contextualCountry = hasMultipleResolvedCountries
    ? null
    : (resolvedCountry ??
      getCountryFromContext(
        options.context?.selectedCountry?.countryId ?? options.activeCountryId,
        options.countryCatalogById,
      ));
  const issueDateText = extractIssueDateText(trimmedInput);
  const unsupportedCountryNames =
    extractUnsupportedCountryNamesFromIssueRequest(
      trimmedInput,
      options.countryCatalog,
      resolvedCountries,
    );

  const commandIntent = detectCommandIntent(trimmedInput);
  if (commandIntent) {
    return commandIntent;
  }

  if (isIssueCapabilityQuestion(trimmedInput)) {
    return {
      type: "GENERAL_QA",
      rawInput: trimmedInput,
    };
  }

  if (!hasMultipleResolvedCountries && resolvedCountry) {
    const explicitReference = getExplicitIssueReference(trimmedInput);
    if (
      explicitReference.referenceType === "none" &&
      isIssueListIntent(trimmedInput) &&
      isBareCountryIssueListRequest(trimmedInput, resolvedCountry)
    ) {
      return {
        type: "COUNTRY_ISSUE_LIST",
        rawInput: trimmedInput,
        country: resolvedCountry,
        candidateCountries: [],
        unsupportedCountryNames: [],
        dateText: issueDateText,
      };
    }
  }

  const matchedCatalogIssue = resolveIssueByTitleAcrossCountries(
    trimmedInput,
    options.countryCatalog,
  );
  if (matchedCatalogIssue && hasSubIssueIntent(trimmedInput)) {
    const subIssueNumber = isSubIssueDetailReference(trimmedInput)
      ? parseOrdinalIndex(trimmedInput)
      : null;
    const subIssue =
      subIssueNumber !== null
        ? (matchedCatalogIssue.issue.subIssues[subIssueNumber - 1] ?? null)
        : null;

    if (subIssueNumber !== null) {
      return {
        type: "SUB_ISSUE_DETAIL",
        rawInput: trimmedInput,
        country: matchedCatalogIssue.country,
        issue: matchedCatalogIssue.issue,
        issueNumber: matchedCatalogIssue.issueNumber,
        subIssue,
        subIssueNumber,
        referenceType: "number",
      };
    }

    return {
      type: "SUB_ISSUE_LIST",
      rawInput: trimmedInput,
      country: matchedCatalogIssue.country,
      issue: matchedCatalogIssue.issue,
      issueNumber: matchedCatalogIssue.issueNumber,
    };
  }
  const shouldOpenMatchedCatalogIssue =
    matchedCatalogIssue &&
    !hasMultipleResolvedCountries &&
    (hasExplicitIssueIntent(trimmedInput) || isIssueListIntent(trimmedInput)) &&
    (!resolvedCountry ||
      resolvedCountry.countryId === matchedCatalogIssue.country.countryId);

  if (shouldOpenMatchedCatalogIssue) {
    return {
      type: "COUNTRY_ISSUE_DETAIL",
      rawInput: trimmedInput,
      country: matchedCatalogIssue.country,
      candidateCountries: [],
      unsupportedCountryNames: [],
      dateText: issueDateText,
      issue: matchedCatalogIssue.issue,
      issueNumber: matchedCatalogIssue.issueNumber,
      referenceType: "title",
      requestedIssueName: matchedCatalogIssue.issue.title,
    };
  }

  if (unsupportedCountryNames.length > 0) {
    const explicitReference = getExplicitIssueReference(trimmedInput);

    if (explicitReference.referenceType !== "none") {
      return {
        type: "COUNTRY_ISSUE_DETAIL",
        rawInput: trimmedInput,
        country: null,
        candidateCountries: resolvedCountries,
        unsupportedCountryNames,
        dateText: issueDateText,
        issue: null,
        issueNumber: explicitReference.issueNumber,
        referenceType: explicitReference.referenceType,
        requestedIssueName: explicitReference.requestedIssueName,
      };
    }

    return {
      type: "COUNTRY_ISSUE_LIST",
      rawInput: trimmedInput,
      country: null,
      candidateCountries: resolvedCountries,
      unsupportedCountryNames,
      dateText: issueDateText,
    };
  }

  if (hasMultipleResolvedCountries) {
    const explicitReference = getExplicitIssueReference(trimmedInput);
    const hasCountryIssueRequest =
      hasExplicitIssueIntent(trimmedInput) ||
      explicitReference.referenceType !== "none" ||
      (isIssueListIntent(trimmedInput) && !isWeatherIntent(trimmedInput));

    if (hasCountryIssueRequest) {
      if (explicitReference.referenceType !== "none") {
        return {
          type: "COUNTRY_ISSUE_DETAIL",
          rawInput: trimmedInput,
          country: null,
          candidateCountries: resolvedCountries,
          unsupportedCountryNames: [],
          dateText: issueDateText,
          issue: null,
          issueNumber: explicitReference.issueNumber,
          referenceType: explicitReference.referenceType,
          requestedIssueName: explicitReference.requestedIssueName,
        };
      }

      return {
        type: "COUNTRY_ISSUE_LIST",
        rawInput: trimmedInput,
        country: null,
        candidateCountries: resolvedCountries,
        unsupportedCountryNames: [],
        dateText: issueDateText,
      };
    }
  }

  const explicitIssueReferenceForQa = getExplicitIssueReference(trimmedInput);
  if (
    contextualCountry &&
    explicitIssueReferenceForQa.referenceType !== "none" &&
    isIssueQaQuestion(trimmedInput, false, true, true)
  ) {
    const matchedIssue = resolveIssueFromInput(
      trimmedInput,
      contextualCountry.issues,
    );

    return {
      type: "ISSUE_QA",
      rawInput: trimmedInput,
      country: contextualCountry,
      issue: matchedIssue.issue,
      issueNumber: explicitIssueReferenceForQa.issueNumber,
      referenceType: explicitIssueReferenceForQa.referenceType,
      requestedIssueName: explicitIssueReferenceForQa.requestedIssueName,
      subIssue: getSelectedSubIssueFromContext(options, matchedIssue.issue),
    };
  }

  if (isWeatherQaQuestion(trimmedInput)) {
    return {
      type: "WEATHER_QA",
      rawInput: trimmedInput,
      comparisonLocationName: extractWeatherQaComparisonLocation(
        trimmedInput,
        options.countryCatalog,
        resolveCountryFromInput,
      ),
    };
  }

  const contextualIssue = getSelectedIssueFromContext(
    options,
    contextualCountry,
  );

  if (
    contextualCountry &&
    contextualIssue.issue &&
    hasSubIssueNavigationContext(options) &&
    isSubIssueBackIntent(trimmedInput)
  ) {
    return {
      type: "SUB_ISSUE_BACK",
      rawInput: trimmedInput,
      country: contextualCountry,
      issue: contextualIssue.issue,
      issueNumber: contextualIssue.issueNumber,
    };
  }

  if (
    contextualCountry &&
    shouldResolveBareOrdinalAsSubIssue(
      trimmedInput,
      options,
      contextualIssue.issue,
    )
  ) {
    const subIssueNumber = parseOrdinalIndex(trimmedInput);
    const subIssue =
      subIssueNumber !== null
        ? (contextualIssue.issue?.subIssues[subIssueNumber - 1] ?? null)
        : null;

    return {
      type: "SUB_ISSUE_DETAIL",
      rawInput: trimmedInput,
      country: contextualCountry,
      issue: contextualIssue.issue,
      issueNumber: contextualIssue.issueNumber,
      subIssue,
      subIssueNumber,
      referenceType: subIssueNumber !== null ? "number" : "none",
    };
  }

  if (hasSubIssueIntent(trimmedInput)) {
    if (!contextualCountry) {
      return {
        type: "SUB_ISSUE_LIST",
        rawInput: trimmedInput,
        country: null,
        issue: null,
        issueNumber: null,
      };
    }

    const matchedIssue = resolveIssueFromInput(
      trimmedInput,
      contextualCountry.issues,
    );
    const isSubIssueDetail = isSubIssueDetailReference(trimmedInput);
    const issue = isSubIssueDetail
      ? (contextualIssue.issue ?? matchedIssue.issue)
      : (matchedIssue.issue ?? contextualIssue.issue);
    const issueNumber = isSubIssueDetail
      ? (contextualIssue.issueNumber ?? matchedIssue.issueNumber)
      : (matchedIssue.issueNumber ?? contextualIssue.issueNumber);

    if (isSubIssueDetail) {
      const subIssueNumber = parseOrdinalIndex(trimmedInput);
      const subIssue =
        subIssueNumber !== null
          ? (issue?.subIssues[subIssueNumber - 1] ?? null)
          : null;

      return {
        type: "SUB_ISSUE_DETAIL",
        rawInput: trimmedInput,
        country: contextualCountry,
        issue,
        issueNumber,
        subIssue,
        subIssueNumber,
        referenceType: subIssueNumber !== null ? "number" : "none",
      };
    }

    return {
      type: "SUB_ISSUE_LIST",
      rawInput: trimmedInput,
      country: contextualCountry,
      issue,
      issueNumber,
    };
  }

  const matchedIssueForQa = contextualCountry
    ? resolveIssueFromInput(trimmedInput, contextualCountry.issues)
    : null;
  const matchedCatalogIssueForQa =
    matchedIssueForQa?.issue || contextualIssue.issue
      ? null
      : resolveIssueByTitleAcrossCountries(
          trimmedInput,
          options.countryCatalog,
        );

  if (
    isIssueQaQuestion(
      trimmedInput,
      Boolean(contextualIssue.issue),
      Boolean(matchedIssueForQa?.issue ?? matchedCatalogIssueForQa?.issue),
      Boolean(contextualCountry ?? matchedCatalogIssueForQa?.country),
    )
  ) {
    const country =
      contextualCountry ?? matchedCatalogIssueForQa?.country ?? null;
    const issue =
      matchedIssueForQa?.issue ??
      contextualIssue.issue ??
      matchedCatalogIssueForQa?.issue ??
      null;
    const issueNumber =
      matchedIssueForQa?.issueNumber ??
      (contextualIssue.issue && country
        ? country.issues.findIndex(
            (candidate) => candidate.id === contextualIssue.issue?.id,
          ) + 1
        : null) ??
      (matchedCatalogIssueForQa?.issue && matchedCatalogIssueForQa.country
        ? matchedCatalogIssueForQa.country.issues.findIndex(
            (candidate) => candidate.id === matchedCatalogIssueForQa.issue?.id,
          ) + 1
        : null);
    return {
      type: "ISSUE_QA",
      rawInput: trimmedInput,
      country,
      issue,
      issueNumber: issueNumber && issueNumber > 0 ? issueNumber : null,
      referenceType:
        matchedIssueForQa?.referenceType ??
        (issue ? "title" : "none"),
      requestedIssueName: matchedIssueForQa?.matchedTitle ?? null,
      subIssue: getSelectedSubIssueFromContext(options, issue),
    };
  }

  if (isScreenContextIntent(trimmedInput)) {
    return {
      type: "SCREEN_CONTEXT",
      rawInput: trimmedInput,
    };
  }

  if (
    contextualCountry &&
    explicitIssueReferenceForQa.referenceType !== "none" &&
    hasExplicitIssueIntent(trimmedInput)
  ) {
    const matchedIssue = resolveIssueFromInput(
      trimmedInput,
      contextualCountry.issues,
    );

    return {
      type: "COUNTRY_ISSUE_DETAIL",
      rawInput: trimmedInput,
      country: contextualCountry,
      candidateCountries: [],
      unsupportedCountryNames: [],
      dateText: issueDateText,
      issue: matchedIssue.issue,
      issueNumber:
        matchedIssue.issueNumber ?? explicitIssueReferenceForQa.issueNumber,
      referenceType:
        matchedIssue.referenceType !== "none"
          ? matchedIssue.referenceType
          : explicitIssueReferenceForQa.referenceType,
      requestedIssueName:
        matchedIssue.matchedTitle ??
        explicitIssueReferenceForQa.requestedIssueName,
    };
  }

  if (isGeneralQaQuestion(trimmedInput)) {
    return {
      type: "GENERAL_QA",
      rawInput: trimmedInput,
    };
  }

  if (isWeatherIntent(trimmedInput)) {
    if (hasExplicitIssueIntent(trimmedInput)) {
      const explicitReference = getExplicitIssueReference(trimmedInput);

      if (contextualCountry) {
        const matchedIssue = resolveIssueFromInput(
          trimmedInput,
          contextualCountry.issues,
        );

        if (
          explicitReference.referenceType !== "none" ||
          matchedIssue.referenceType === "title"
        ) {
          return {
            type: "COUNTRY_ISSUE_DETAIL",
            rawInput: trimmedInput,
            country: contextualCountry,
            candidateCountries: [],
            unsupportedCountryNames: [],
            dateText: issueDateText,
            issue: matchedIssue.issue,
            issueNumber: matchedIssue.issueNumber,
            referenceType:
              matchedIssue.referenceType !== "none"
                ? matchedIssue.referenceType
                : explicitReference.referenceType,
            requestedIssueName:
              matchedIssue.matchedTitle ?? explicitReference.requestedIssueName,
          };
        }

        return {
          type: "COUNTRY_ISSUE_LIST",
          rawInput: trimmedInput,
          country: contextualCountry,
          candidateCountries: [],
          unsupportedCountryNames: [],
          dateText: issueDateText,
        };
      }
    }

    const locationName = extractWeatherLocation(
      trimmedInput,
      options.countryCatalog,
      resolveCountryFromInput,
    );
    const weatherDateRequest = resolveWeatherDateRequest(trimmedInput);

    return {
      type: "WEATHER",
      rawInput: trimmedInput,
      dateKey: weatherDateRequest?.dateKey ?? null,
      dateLabel: weatherDateRequest?.label ?? null,
      locationName,
      needsLocation:
        locationName === null &&
        !(weatherDateRequest && options.previousWeatherLocationName),
    };
  }

  if (
    options.previousIntentType === "WEATHER" &&
    !isPersonalIssueIntent(trimmedInput) &&
    !isWorldTopIssueIntent(trimmedInput) &&
    !hasExplicitIssueIntent(trimmedInput)
  ) {
    const locationName =
      extractWeatherLocation(
        trimmedInput,
        options.countryCatalog,
        resolveCountryFromInput,
      ) ??
      extractWeatherLocationFromFollowUp(trimmedInput);

    if (locationName) {
      const weatherDateRequest = resolveWeatherDateRequest(trimmedInput);
      return {
        type: "WEATHER",
        rawInput: trimmedInput,
        dateKey: weatherDateRequest?.dateKey ?? null,
        dateLabel: weatherDateRequest?.label ?? null,
        locationName,
        needsLocation: false,
      };
    }
  }

  if (
    hasWeatherDateReference(trimmedInput) &&
    options.previousWeatherLocationName &&
    !isPersonalIssueIntent(trimmedInput) &&
    !isWorldTopIssueIntent(trimmedInput) &&
    !hasExplicitIssueIntent(trimmedInput)
  ) {
    const weatherDateRequest = resolveWeatherDateRequest(trimmedInput);
    return {
      type: "WEATHER",
      rawInput: trimmedInput,
      dateKey: weatherDateRequest?.dateKey ?? null,
      dateLabel: weatherDateRequest?.label ?? null,
      locationName: null,
      needsLocation: false,
    };
  }

  if (
    hasIssueContextIntent(
      trimmedInput,
      Boolean(resolvedCountry),
      Boolean(contextualCountry),
    )
  ) {
    const explicitReference = getExplicitIssueReference(trimmedInput);

    if (contextualCountry) {
      const matchedIssue = resolveIssueFromInput(
        trimmedInput,
        contextualCountry.issues,
      );
      const isBareListRequest =
        resolvedCountry &&
        explicitReference.referenceType === "none" &&
        isIssueListIntent(trimmedInput) &&
        isBareCountryIssueListRequest(trimmedInput, contextualCountry);

      if (
        !isBareListRequest &&
        (explicitReference.referenceType !== "none" ||
          matchedIssue.referenceType === "title")
      ) {
        return {
          type: "COUNTRY_ISSUE_DETAIL",
          rawInput: trimmedInput,
          country: contextualCountry,
          candidateCountries: [],
          unsupportedCountryNames: [],
          dateText: issueDateText,
          issue: matchedIssue.issue,
          issueNumber: matchedIssue.issueNumber,
          referenceType:
            matchedIssue.referenceType !== "none"
              ? matchedIssue.referenceType
              : explicitReference.referenceType,
          requestedIssueName:
            matchedIssue.matchedTitle ?? explicitReference.requestedIssueName,
        };
      }

      if (resolvedCountry || isIssueListIntent(trimmedInput)) {
        return {
          type: "COUNTRY_ISSUE_LIST",
          rawInput: trimmedInput,
          country: contextualCountry,
          candidateCountries: [],
          unsupportedCountryNames: [],
          dateText: issueDateText,
        };
      }
    }

    if (explicitReference.referenceType !== "none") {
      return {
        type: "COUNTRY_ISSUE_DETAIL",
        rawInput: trimmedInput,
        country: null,
        candidateCountries: hasMultipleResolvedCountries
          ? resolvedCountries
          : [],
        unsupportedCountryNames: [],
        dateText: issueDateText,
        issue: null,
        issueNumber: explicitReference.issueNumber,
        referenceType: explicitReference.referenceType,
        requestedIssueName: explicitReference.requestedIssueName,
      };
    }

    if (isIssueListIntent(trimmedInput)) {
      return {
        type: "COUNTRY_ISSUE_LIST",
        rawInput: trimmedInput,
        country: null,
        candidateCountries: hasMultipleResolvedCountries
          ? resolvedCountries
          : [],
        unsupportedCountryNames: [],
        dateText: issueDateText,
      };
    }
  }

  return {
    type: "UNKNOWN",
    rawInput: trimmedInput,
  };
}

export const keywordIntentDetector: ChatIntentDetector = {
  detect: detectChatIntent,
};
