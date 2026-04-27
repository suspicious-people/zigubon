import type { InfoModalPayload, InfoModalType } from "@/store/ui-store";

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
      kind: "issue-focus";
      label: string;
      countryId: string;
      countryName: string;
      issueId: string;
      issueTitle: string;
    };

export type ChatMessage = {
  id: string;
  role: "bot" | "user";
  text: string;
  actions?: ChatAction[];
};
