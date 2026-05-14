export type AiContentStatusValue =
  | "READY"
  | "PENDING"
  | "PROCESSING"
  | "FAILED"
  | "SKIPPED"
  | string;

export type AiContentStatus = {
  status: AiContentStatusValue;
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

export type ArticleTitleTranslationRequest = {
  article_id: string;
  previous_status?: AiContentStatusValue | null;
  next_status: AiContentStatusValue;
  job_created: boolean;
  duplicate_prevented: boolean;
  retryable: boolean;
};
