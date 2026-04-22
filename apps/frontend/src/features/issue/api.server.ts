import { requestBff } from "@/lib/api-client";

import { IssueDetail } from "@/features/issue/types";

export function getIssueDetailFromServer(issueId: string) {
  return requestBff<IssueDetail>(`/issue/${issueId}`);
}
