import { getArticlesFromApi } from "@/features/article/api.client";
import { getArticlesFromServer } from "@/features/article/api.server";
import { USE_BFF_PROXY } from "@/lib/constants";

export function getArticles(issueId: string) {
  return USE_BFF_PROXY
    ? getArticlesFromServer(issueId)
    : getArticlesFromApi(issueId);
}
