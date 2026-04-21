type SubIssueListProps = {
  items: string[];
};

export default function SubIssueList({ items }: SubIssueListProps) {
  return (
    <ul className="space-y-1 text-sm">
      {items.map((item) => (
        <li key={item} className="rounded bg-secondary/40 px-2 py-1">
          {item}
        </li>
      ))}
    </ul>
  );
}
