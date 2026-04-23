"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useArticles } from "@/features/article/hooks";
import ArticleCard from "@/features/article/components/ArticleCard";

type ArticleListModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  issueId: string | null;
  title: string;
};

export default function ArticleListModal({ open, onOpenChange, title }: ArticleListModalProps) {
  // 백엔드 API 대신 사용할 임의의 목 데이터
  const mockArticles = [
    {
      id: "1",
      title: `${title}에 대한 새로운 정책 발표, 향후 전망은?`,
      source: "글로벌뉴스",
      url: "#",
      publishedAt: "2026.04.23",
    },
    {
      id: "2",
      title: `전문가들, "${title} 해결을 위한 국제적 협력 촉구"`,
      source: "지구환경신문",
      url: "#",
      publishedAt: "2026.04.22",
    },
    {
      id: "3",
      title: `시민단체, ${title} 관련 대규모 캠페인 시작`,
      source: "세계일보",
      url: "#",
      publishedAt: "2026.04.20",
    },
    {
      id: "4",
      title: `${title} 위기 속에서 발견한 새로운 기회들`,
      source: "테크미래",
      url: "#",
      publishedAt: "2026.04.18",
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl border border-white/20 bg-[#0d1a2f]/95 p-0 text-white shadow-[0_28px_90px_rgba(2,8,22,0.72)] backdrop-blur-xl">
        <DialogHeader className="px-8 pb-3 pt-8 text-left">
          <DialogTitle className="text-2xl font-semibold tracking-tight text-white">
            관련 기사 목록
          </DialogTitle>
          <DialogDescription className="text-base text-white/70">
            {title}에 대한 관련 기사들을 확인해보세요.
          </DialogDescription>
        </DialogHeader>
        
        <div className="max-h-[60vh] overflow-y-auto px-8 pb-8 pt-2">
          <div className="grid gap-3">
            {mockArticles.map((article) => (
              <a 
                key={article.id} 
                href={article.url} 
                target="_blank" 
                rel="noopener noreferrer"
                className="block transition-transform hover:-translate-y-0.5"
              >
                <ArticleCard 
                  title={article.title} 
                  source={article.source} 
                  publishedAt={article.publishedAt} 
                />
              </a>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
