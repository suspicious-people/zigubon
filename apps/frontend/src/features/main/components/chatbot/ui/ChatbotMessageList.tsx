"use client";

import { useState } from "react";
import {
  Bot,
  CloudSun,
  Compass,
  ExternalLink,
  Globe2,
  PlayCircle,
  Sparkles,
  User,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/action/button";
import { cn } from "@/lib/utils";
import type {
  ChatAction,
  ChatExampleCard,
  ChatRelatedVideo,
  ChatMessage,
} from "@/features/main/components/chatbot/core/chatbot.types";

type ChatbotMessageListProps = {
  messages: ChatMessage[];
  onActionClick: (action: ChatAction) => void;
  messageListRef: React.RefObject<HTMLDivElement | null>;
};

type MessageArticleLink = {
  label: string;
  title: string;
  url: string;
};

const URL_LINE_REGEX = /^\s*(https?:\/\/\S+)\s*$/i;
const SOURCE_NAME_REGEX = /\(([^()]+)\)\s*$/;

function cleanSourceTitle(line: string) {
  return line
    .replace(/^\s*(?:[-*]|\d+\.)\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function buildArticleLinkLabel(title: string, index: number) {
  const sourceName = title.match(SOURCE_NAME_REGEX)?.[1]?.trim();
  if (sourceName) {
    return `${sourceName} 기사 보기`;
  }

  return `기사 ${index} 보기`;
}

function parseMessageArticleLinks(text: string) {
  const displayLines: string[] = [];
  const links: MessageArticleLink[] = [];

  for (const line of text.split("\n")) {
    const urlMatch = line.match(URL_LINE_REGEX);
    if (!urlMatch) {
      displayLines.push(line);
      continue;
    }

    const previousLine =
      [...displayLines].reverse().find((candidate) => candidate.trim()) ?? "";
    const title = cleanSourceTitle(previousLine);

    links.push({
      label: buildArticleLinkLabel(title, links.length + 1),
      title: title || `기사 ${links.length + 1}`,
      url: urlMatch[1],
    });
  }

  return {
    links,
    text: displayLines.join("\n").trimEnd(),
  };
}

function formatVideoPublishedDate(publishedAt?: string | null) {
  if (!publishedAt) return null;

  const date = new Date(publishedAt);
  if (Number.isNaN(date.getTime())) return null;

  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

function decodeHtmlEntities(value: string) {
  return value
    .replace(/&#(\d+);/g, (_, code: string) => {
      const codePoint = Number(code);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : _;
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => {
      const codePoint = Number.parseInt(code, 16);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : _;
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

function ChatbotRelatedVideoList({ videos }: { videos: ChatRelatedVideo[] }) {
  const [expandedVideoId, setExpandedVideoId] = useState<string | null>(null);

  if (!videos.length) return null;

  return (
    <div className="mt-4 space-y-3">
      <p className="text-xs font-bold text-cyan-50/85">함께 볼 영상</p>
      {videos.map((video) => {
        const publishedDate = formatVideoPublishedDate(video.publishedAt);
        const title = decodeHtmlEntities(video.title);
        const channelTitle = decodeHtmlEntities(video.channelTitle);
        const reason = decodeHtmlEntities(video.reason);
        const isExpanded = expandedVideoId === video.videoId;

        return (
          <section
            key={video.videoId}
            className="overflow-hidden rounded-lg border border-cyan-100/14 bg-slate-950/60 p-2"
          >
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() =>
                  setExpandedVideoId(isExpanded ? null : video.videoId)
                }
                className="relative h-20 w-32 shrink-0 overflow-hidden rounded-md border border-white/10 bg-slate-900 text-white shadow-inner transition hover:border-cyan-200/35"
                aria-label={`${title} 영상 재생`}
              >
                {video.thumbnailUrl ? (
                  <span
                    className="absolute inset-0 bg-cover bg-center"
                    style={{ backgroundImage: `url(${video.thumbnailUrl})` }}
                  />
                ) : (
                  <span className="absolute inset-0 bg-cyan-950/70" />
                )}
                <span className="absolute inset-0 bg-black/18" />
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-red-600/95 text-white shadow-[0_8px_20px_rgba(0,0,0,0.35)]">
                    <PlayCircle className="h-5 w-5" />
                  </span>
                </span>
              </button>
              <div className="min-w-0 flex-1 space-y-1">
                <a
                  href={video.url}
                  target="_blank"
                  rel="noreferrer"
                  title={title}
                  className="line-clamp-2 text-sm font-bold leading-5 text-white hover:text-cyan-100"
                >
                  {title}
                </a>
                <p className="truncate text-xs leading-5 text-white/62">
                  {channelTitle}
                  {publishedDate ? ` · ${publishedDate}` : ""}
                </p>
                <p className="line-clamp-2 text-xs leading-5 text-cyan-50/70">
                  {reason}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedVideoId(isExpanded ? null : video.videoId)
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-cyan-200/18 bg-cyan-200/10 px-2 py-1 text-[0.7rem] font-bold leading-4 text-cyan-50 transition hover:bg-cyan-200/18"
                  >
                    <PlayCircle className="h-3.5 w-3.5" />
                    {isExpanded ? "닫기" : "재생"}
                  </button>
                  <a
                    href={video.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.06] px-2 py-1 text-[0.7rem] font-bold leading-4 text-white/76 transition hover:bg-white/10 hover:text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    YouTube
                  </a>
                </div>
              </div>
            </div>
            {isExpanded ? (
              <div className="mt-3 overflow-hidden rounded-md border border-white/10 bg-black">
                <div className="aspect-video w-full">
                  <iframe
                    className="h-full w-full"
                    src={video.embedUrl}
                    title={title}
                    loading="lazy"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-white/10 bg-slate-950 px-3 py-2">
                  <p className="min-w-0 text-[0.7rem] leading-4 text-white/56">
                    재생이 안 되면 YouTube에서 열어주세요.
                  </p>
                  <a
                    href={video.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/10 bg-white/[0.06] px-2 py-1 text-[0.7rem] font-bold leading-4 text-white/78 transition hover:bg-white/10 hover:text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    열기
                  </a>
                </div>
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

function getExampleCardIcon(title: string) {
  if (title.includes("화면")) return Compass;
  if (title.includes("국가")) return Globe2;
  if (title.includes("날씨")) return CloudSun;
  if (title.includes("음성")) return Volume2;
  return Sparkles;
}

function ChatbotExampleBoard({
  cards,
  messageId,
  onActionClick,
}: {
  cards: ChatExampleCard[];
  messageId: string;
  onActionClick: (action: ChatAction) => void;
}) {
  return (
    <div className="mt-3">
      <div className="grid grid-cols-2 gap-2" aria-label="질문 예시">
        {cards.map((card, cardIndex) => {
          const Icon = getExampleCardIcon(card.title);
          const examples = card.examples.slice(0, 1);

          return (
            <section
              key={`${messageId}-example-group-${card.title}`}
              className="rounded-lg border border-cyan-100/14 bg-slate-950/44 p-2"
            >
              <div className="flex items-center gap-1.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-cyan-300/12 text-cyan-50">
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold leading-4 text-cyan-50">
                    {card.title}
                  </p>
                  <p className="mt-0.5 line-clamp-1 break-keep text-[0.66rem] leading-[0.875rem] text-cyan-50/58">
                    {card.description}
                  </p>
                </div>
              </div>
              <div className="mt-1.5 space-y-1">
                {examples.map((example, exampleIndex) => (
                  <button
                    key={`${messageId}-${cardIndex}-${exampleIndex}`}
                    type="button"
                    onClick={() =>
                      onActionClick({
                        kind: "follow-up-intent",
                        label: example.label,
                        inputText: example.inputText,
                      })
                    }
                    className="block min-h-7 w-full whitespace-normal break-keep rounded-md border border-white/10 bg-white/[0.07] px-2 py-1 text-left text-[0.68rem] font-bold leading-[0.875rem] text-white/84 transition hover:border-cyan-200/35 hover:bg-cyan-200/13 hover:text-white"
                  >
                    {example.label}
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function ChatbotMessageList({
  messages,
  onActionClick,
  messageListRef,
}: ChatbotMessageListProps) {
  return (
    <div
      ref={messageListRef}
      className="themed-scrollbar flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4"
    >
      {messages.map((message) => {
        const parsedMessage =
          message.role === "bot"
            ? parseMessageArticleLinks(message.text)
            : { links: [], text: message.text };

        return (
          <article
            key={message.id}
            className={cn(
              "flex gap-3",
              message.role === "user" ? "justify-end" : "justify-start",
            )}
          >
            {message.role === "bot" ? (
              <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl bg-sky-400/15 text-sky-100">
                <Bot className="h-4 w-4" />
              </div>
            ) : null}

            <div
              className={cn(
                "rounded-2xl px-4 py-3 text-sm leading-6 shadow-[0_12px_30px_rgba(2,6,23,0.18)]",
                message.exampleCards?.length
                  ? "max-w-[calc(100%-2.75rem)]"
                  : message.relatedVideos?.length
                    ? "max-w-[calc(100%-2.75rem)]"
                    : "max-w-[85%]",
                message.role === "user"
                  ? "rounded-tr-md bg-sky-500 text-white"
                  : "rounded-tl-md border border-white/10 bg-white/7 text-white/90",
              )}
            >
              {message.status === "typing" ? (
                <div
                  className="flex h-6 items-center gap-1.5"
                  role="status"
                  aria-label="챗봇 응답 작성 중"
                >
                  {[0, 1, 2].map((dot) => (
                    <span
                      key={dot}
                      className="h-2 w-2 animate-pulse rounded-full bg-white/70"
                      style={{ animationDelay: `${dot * 140}ms` }}
                    />
                  ))}
                </div>
              ) : (
                <>
                  <p className="whitespace-pre-wrap break-words">
                    {parsedMessage.text}
                  </p>
                  {parsedMessage.links.length ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {parsedMessage.links.map((link) => (
                        <Button
                          key={`${message.id}-${link.url}`}
                          asChild
                          variant="outline"
                          size="sm"
                          className="border-emerald-300/25 bg-emerald-400/10 text-xs text-emerald-50 hover:bg-emerald-400/20"
                        >
                          <a
                            href={link.url}
                            target="_blank"
                            rel="noreferrer"
                            title={link.title}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            {link.label}
                          </a>
                        </Button>
                      ))}
                    </div>
                  ) : null}
                  {message.exampleCards?.length ? (
                    <ChatbotExampleBoard
                      cards={message.exampleCards}
                      messageId={message.id}
                      onActionClick={onActionClick}
                    />
                  ) : null}
                  {message.relatedVideos?.length ? (
                    <ChatbotRelatedVideoList videos={message.relatedVideos} />
                  ) : null}
                </>
              )}
              {message.actions?.length ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {message.actions.map((action, index) => (
                    <Button
                      key={`${message.id}-${action.kind}-${action.label}-${index}`}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="border-sky-300/20 bg-sky-400/10 text-xs text-sky-50 hover:bg-sky-400/20"
                      onClick={() => onActionClick(action)}
                    >
                      {action.label}
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>

            {message.role === "user" ? (
              <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-white/85">
                <User className="h-4 w-4" />
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
