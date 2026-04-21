type ArticleCardProps = {
  title: string;
  source: string;
  publishedAt: string;
};

export default function ArticleCard({ title, source, publishedAt }: ArticleCardProps) {
  return (
    <article className="rounded-xl border border-border bg-card p-4">
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1 text-xs text-muted-foreground">
        {source} · {publishedAt}
      </p>
    </article>
  );
}
