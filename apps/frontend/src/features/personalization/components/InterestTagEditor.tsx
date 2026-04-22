type InterestTagEditorProps = {
  tags: string[];
};

export default function InterestTagEditor({ tags }: InterestTagEditorProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-sm font-medium">관심 태그</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {tags.map((tag) => (
          <span
            key={tag}
            className="rounded-full bg-secondary px-2 py-1 text-xs"
          >
            {tag}
          </span>
        ))}
      </div>
    </div>
  );
}
