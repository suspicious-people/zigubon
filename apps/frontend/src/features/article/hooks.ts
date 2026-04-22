import { useEffect, useState } from "react";

import { getArticles } from "@/features/article/service";
import { ArticleItem } from "@/features/article/types";

export function useArticles(issueId: string) {
  const [articles, setArticles] = useState<ArticleItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!issueId) return;

    let mounted = true;
    setLoading(true);
    getArticles(issueId)
      .then((data) => {
        if (!mounted) return;
        setArticles(data);
        setError(null);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : "Unknown error");
      })
      .finally(() => {
        if (!mounted) return;
        setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [issueId]);

  return { articles, loading, error };
}
