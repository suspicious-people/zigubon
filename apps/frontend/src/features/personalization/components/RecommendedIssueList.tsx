type RecommendedIssueListProps = {
  issues: string[];
};

export default function RecommendedIssueList({
  issues,
}: RecommendedIssueListProps) {
  return (
    <ul className="space-y-2">
      {issues.map((issue) => (
        <li key={issue} className="rounded-lg border border-border p-3 text-sm">
          {issue}
        </li>
      ))}
    </ul>
  );
}
