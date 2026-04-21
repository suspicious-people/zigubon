import { requestBackend } from "@/lib/api-client";

import { IssueDetail } from "@/features/issue/types";

export function getIssueDetailFromApi(issueId: string) {
  return requestBackend<IssueDetail>(`/api/issues/${issueId}`);
}
