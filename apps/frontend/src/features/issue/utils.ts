import { IssueDetail } from "@/features/issue/types";

export function sortIssuesByImpact(issues: IssueDetail[]) {
  return [...issues].sort((a, b) => b.impactScore - a.impactScore);
}
