import { getIssueDetailFromApi } from "@/features/issue/api.client";
import { getIssueDetailFromServer } from "@/features/issue/api.server";
import { USE_BFF_PROXY } from "@/lib/constants";

export function getIssueDetail(issueId: string) {
  return USE_BFF_PROXY ? getIssueDetailFromServer(issueId) : getIssueDetailFromApi(issueId);
}
