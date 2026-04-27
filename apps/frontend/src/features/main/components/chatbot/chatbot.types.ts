import type { InfoModalType } from "@/store/ui-store";

export type ChatAction =
  | {
      kind: "info-modal";
      label: string;
      infoModalType: InfoModalType;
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
