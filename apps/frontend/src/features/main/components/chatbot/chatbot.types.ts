import type { IssueData } from "@/features/main/components/globe.types";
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

export type CountryCatalogItem = {
  countryId: string;
  countryName: string;
  aliases: string[];
  issues: IssueData[];
};

export type ChatMessage = {
  id: string;
  role: "bot" | "user";
  text: string;
  actions?: ChatAction[];
};

export type IssueMatchResult = {
  issue: IssueData | null;
  issueNumber: number | null;
};
