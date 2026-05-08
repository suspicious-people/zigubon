"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay/dialog";
import ArticleCard from "@/features/article/components/ArticleCard";
import type { ArticleItem } from "@/features/article/types";

type ArticleListModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  issueId: string | null;
  articles?: ArticleItem[];
  title: string;
};

function formatArticleDate(value: string | null | undefined) {
  if (!value) {
    return "발행일 미상";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export default function ArticleListModal({
  open,
  onOpenChange,
  articles = [],
  title,
}: ArticleListModalProps) {
  const hasArticles = articles.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl border border-border/80 bg-card/88 p-0 text-foreground shadow-[0_28px_90px_rgba(2,8,22,0.56)] backdrop-blur-xl">
        <DialogHeader className="px-8 pb-3 pt-8 text-left">
          <DialogTitle className="text-2xl font-semibold tracking-tight text-foreground">
            관련 기사 목록
          </DialogTitle>
          <DialogDescription className="text-muted-foreground text-base">
            {title}에 대한 관련 기사들을 확인해보세요.
          </DialogDescription>
        </DialogHeader>

        <div className="themed-scrollbar max-h-[60vh] overflow-y-auto px-8 pb-8 pt-2">
          {hasArticles ? (
            <div className="grid gap-3">
              {articles.map((article) => (
                <a
                  key={article.id}
                  href={article.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-[1.15rem] transition-transform hover:-translate-y-0.5"
                >
                  <ArticleCard
                    title={article.title}
                    source={article.sourceName ?? article.source ?? "출처 미상"}
                    publishedAt={formatArticleDate(article.publishedAt)}
                  />
                </a>
              ))}
            </div>
          ) : (
            <div className="rounded-[1.15rem] border border-dashed border-border/70 px-4 py-8 text-center">
              <p className="text-sm font-medium text-foreground">
                연결된 근거 기사가 없습니다.
              </p>
              <p className="text-muted-foreground mt-1 text-xs">
                요약 생성이 완료되면 사용된 기사 목록이 표시됩니다.
              </p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
