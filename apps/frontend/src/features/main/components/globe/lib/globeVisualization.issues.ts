import type {
  CountryIssueData,
  IssueData,
  SubIssueData,
} from "@/features/main/components/globe/lib/globe.types";

const DEFAULT_SUB_ISSUE_TEMPLATES: Array<{
  title: string;
  detail: (issueTitle: string, iso: string) => string;
}> = Array.from({ length: 10 }, (_, index) => ({
  title: `서브이슈 ${index + 1}`,
  detail: (issueTitle, iso) =>
    `${iso}의 "${issueTitle}" 이슈에서 서브이슈 ${index + 1}의 흐름을 점검합니다.`,
}));

function expandSubIssues(issue: IssueData, iso: string): SubIssueData[] {
  return DEFAULT_SUB_ISSUE_TEMPLATES.map((template, index) => {
    const existing = issue.subIssues[index];
    return {
      id: existing?.id ?? `${issue.id}-sub-${index + 1}`,
      title: template.title,
      detail: existing?.detail ?? template.detail(issue.title, iso),
    };
  });
}

export function normalizeCountryIssueData(
  countryIssueData: CountryIssueData,
  iso: string,
): CountryIssueData {
  return {
    ...countryIssueData,
    issues: countryIssueData.issues.map((issue) => ({
      ...issue,
      subIssues: expandSubIssues(issue, iso),
    })),
  };
}
