import { getArticlesFromApi } from "@/features/article/api.client";
import { getArticlesFromBff } from "@/features/article/api.bff";

const USE_BFF = process.env.NEXT_PUBLIC_USE_BFF !== "false";

export function getArticles(issueId: string) {
  return USE_BFF ? getArticlesFromBff(issueId) : getArticlesFromApi(issueId);
}
