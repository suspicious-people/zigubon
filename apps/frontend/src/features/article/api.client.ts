import { requestBff } from "@/lib/api-client";

import { ArticleTitleTranslationRequest } from "@/features/article/types";
import type { ApiResponse } from "@/types/api";

export function requestArticleTitleTranslation(articleId: string) {
  return requestBff<ApiResponse<ArticleTitleTranslationRequest>>(
    `/articles/${articleId}/title-translation/request`,
    {
      method: "POST",
    },
  );
}
