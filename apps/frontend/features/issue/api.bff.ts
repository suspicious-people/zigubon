import { requestBff } from "@/lib/api-client";

import { IssueDetail } from "@/features/issue/types";

export function getIssueDetailFromBff(issueId: string) {
  return requestBff<IssueDetail>(`/issue/${issueId}`);
}
