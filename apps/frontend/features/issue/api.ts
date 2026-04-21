import { getIssueDetailFromApi } from "@/features/issue/api.client";
import { getIssueDetailFromBff } from "@/features/issue/api.bff";

const USE_BFF = process.env.NEXT_PUBLIC_USE_BFF !== "false";

export function getIssueDetail(issueId: string) {
  return USE_BFF ? getIssueDetailFromBff(issueId) : getIssueDetailFromApi(issueId);
}
