type IssueSidebarProps = {
  issueTitles: string[];
};

export default function IssueDetailPanel({ issueTitles }: IssueSidebarProps) {
  return (
    <aside className="rounded-xl border border-border bg-card/40 p-4">
      <h2 className="mb-2 text-sm font-semibold">Issues</h2>
      <ul className="space-y-1 text-sm text-muted-foreground">
        {issueTitles.map((title) => (
          <li key={title}>{title}</li>
        ))}
      </ul>
    </aside>
  );
}
