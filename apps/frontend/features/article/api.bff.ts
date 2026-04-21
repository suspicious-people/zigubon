import { requestBff } from "@/lib/api-client";

import { ArticleItem } from "@/features/article/types";

export function getArticlesFromBff(issueId: string) {
  return requestBff<ArticleItem[]>("/article", {
    query: { issueId },
  });
}
