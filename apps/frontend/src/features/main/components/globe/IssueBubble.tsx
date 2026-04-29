type IssueBubbleProps = {
  title: string;
};

export default function IssueBubble({ title }: IssueBubbleProps) {
  return (
    <div className="rounded-full bg-primary/20 px-3 py-1 text-xs">{title}</div>
  );
}
