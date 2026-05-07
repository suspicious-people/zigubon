import { extractOrdinal } from "@/features/main/components/chatbot/intent/chatbot.ordinal";
const CURRENT_ISSUE_REGEX = /(이|그|해당|현재)\s*(이슈|문제|항목)/;
const RECENT_REFERENCE_REGEX =
  /(방금|아까|직전|마지막).*(본|열었던|봤던|확인한|연)/;
const SUB_ISSUE_WORD_REGEX = /(하위\s*이슈|서브\s*이슈|세부\s*이슈)/;

export function parseOrdinalIndex(input: string) {
  return extractOrdinal(input);
}

export function hasCurrentIssueReference(input: string) {
  return CURRENT_ISSUE_REGEX.test(input) || RECENT_REFERENCE_REGEX.test(input);
}

export function hasSubIssueIntent(input: string) {
  return SUB_ISSUE_WORD_REGEX.test(input);
}
