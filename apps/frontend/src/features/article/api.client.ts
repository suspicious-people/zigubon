import { requestBackend } from "@/lib/api-client";

import { ArticleItem } from "@/features/article/types";

export function getArticlesFromApi(issueId: string) {
  return requestBackend<ArticleItem[]>("/api/articles", {
    query: { issueId },
  });
}
