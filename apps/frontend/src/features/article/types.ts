export type AiContentStatus = {
  status: "READY" | "PENDING" | "PROCESSING" | "FAILED" | "SKIPPED" | string;
  displayMessage: string;
};

export type ArticleItem = {
  id: string;
  title: string;
  url: string;
  source?: string;
  sourceName?: string;
  publishedAt?: string | null;
  titleStatus?: AiContentStatus | null;
};
