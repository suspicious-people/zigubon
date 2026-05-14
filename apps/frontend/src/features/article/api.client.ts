import { requestBackend, requestBff } from "@/lib/api-client";

import {
  ArticleItem,
  ArticleTitleTranslationRequest,
} from "@/features/article/types";
import type { ApiResponse } from "@/types/api";

export function getArticlesFromApi(issueId: string) {
  return requestBackend<ArticleItem[]>("/api/articles", {
    query: { issueId },
  });
}

export function requestArticleTitleTranslation(articleId: string) {
  return requestBff<ApiResponse<ArticleTitleTranslationRequest>>(
    `/articles/${articleId}/title-translation/request`,
    {
      method: "POST",
    },
  );
}
