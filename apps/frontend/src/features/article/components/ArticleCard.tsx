type ArticleCardProps = {
  title: string;
  source: string;
  publishedAt: string;
};

export default function ArticleCard({ title, source, publishedAt }: ArticleCardProps) {
  return (
    <article className="rounded-[1.15rem] border border-border/75 bg-background/22 p-4 shadow-[0_14px_36px_rgba(2,6,23,0.1)] backdrop-blur-lg transition-[border-color,background-color,transform] hover:border-accent/20 hover:bg-background/30">
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      <p className="text-muted-foreground mt-1 text-xs">
        {source} · {publishedAt}
      </p>
    </article>
  );
}
