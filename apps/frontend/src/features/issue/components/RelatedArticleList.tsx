type RelatedArticle = {
  id: string;
  title: string;
};

type RelatedArticleListProps = {
  articles: RelatedArticle[];
};

export default function RelatedArticleList({
  articles,
}: RelatedArticleListProps) {
  return (
    <ul className="space-y-2">
      {articles.map((article) => (
        <li
          key={article.id}
          className="rounded-lg border border-border p-3 text-sm"
        >
          {article.title}
        </li>
      ))}
    </ul>
  );
}
