"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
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
  X,
} from "lucide-react";
import { Button } from "@/components/ui/action/button";
import { cn } from "@/lib/utils";
import type {
  ChatAction,
  ChatExampleCard,
  ChatRelatedVideo,
  ChatRelatedVideoPlaybackRequest,
  ChatRelatedVideoPlaybackState,
  ChatMessage,
} from "@/features/main/components/chatbot/core/chatbot.types";

type ChatbotMessageListProps = {
  messages: ChatMessage[];
  onRelatedVideoPlaybackStateChange?: (
    state: ChatRelatedVideoPlaybackState,
  ) => void;
  relatedVideoPlaybackRequest: ChatRelatedVideoPlaybackRequest | null;
  onActionClick: (action: ChatAction) => void;
  messageListRef: React.RefObject<HTMLDivElement | null>;
};

type MessageArticleLink = {
  label: string;
  title: string;
  url: string;
};

const RELATED_VIDEO_LIST_PANEL_WIDTH = 720;
const RELATED_VIDEO_LIST_PANEL_GAP = 12;
const RELATED_VIDEO_LIST_PANEL_MARGIN = 12;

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

function buildYoutubeEmbedSrc(embedUrl: string, shouldAutoplay: boolean) {
  try {
    const url = new URL(embedUrl);
    url.searchParams.set("playsinline", "1");
    url.searchParams.set("rel", "0");
    if (shouldAutoplay) {
      url.searchParams.set("autoplay", "1");
    }
    return url.toString();
  } catch {
    const separator = embedUrl.includes("?") ? "&" : "?";
    return `${embedUrl}${separator}playsinline=1&rel=0${
      shouldAutoplay ? "&autoplay=1" : ""
    }`;
  }
}

function ChatbotRelatedVideoList({
  messageId,
  onPlaybackStateChange,
  playbackRequest,
  videos,
}: {
  messageId: string;
  onPlaybackStateChange?: (state: ChatRelatedVideoPlaybackState) => void;
  playbackRequest: ChatRelatedVideoPlaybackRequest | null;
  videos: ChatRelatedVideo[];
}) {
  const [modalVideoId, setModalVideoId] = useState<string | null>(null);
  const [isListModalOpen, setIsListModalOpen] = useState(false);
  const [sidePanelStyle, setSidePanelStyle] = useState<CSSProperties>({});
  const videoRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    onPlaybackStateChange?.({
      isModalOpen: Boolean(modalVideoId || isListModalOpen),
      requestId: Date.now(),
    });
  }, [isListModalOpen, modalVideoId, onPlaybackStateChange]);

  useEffect(() => {
    if (playbackRequest?.mode === "close-modal") {
      setModalVideoId(null);
      setIsListModalOpen(false);
      return;
    }

    if (playbackRequest?.mode === "list") {
      if (playbackRequest.messageId === messageId) {
        setModalVideoId(null);
        setIsListModalOpen(true);
      }
      return;
    }

    if (
      !playbackRequest ||
      playbackRequest.messageId !== messageId ||
      !playbackRequest.videoId ||
      !videos.some((video) => video.videoId === playbackRequest.videoId)
    ) {
      return;
    }

    const { videoId } = playbackRequest;

    setModalVideoId(videoId);

    window.requestAnimationFrame(() => {
      videoRefs.current[videoId]?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    });
  }, [messageId, playbackRequest, videos]);

  useEffect(() => {
    if (!modalVideoId && !isListModalOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setModalVideoId(null);
        setIsListModalOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isListModalOpen, modalVideoId]);

  useEffect(() => {
    if (!modalVideoId && !isListModalOpen) return;

    const updateSidePanelPosition = () => {
      if (window.innerWidth < 768) {
        setSidePanelStyle({
          bottom: RELATED_VIDEO_LIST_PANEL_MARGIN,
          height: "min(58vh, 32rem)",
          left: RELATED_VIDEO_LIST_PANEL_MARGIN,
          width: `calc(100vw - ${RELATED_VIDEO_LIST_PANEL_MARGIN * 2}px)`,
        });
        return;
      }

      const anchor = document.getElementById("main-chatbot-panel");
      const fallbackWidth = Math.min(
        RELATED_VIDEO_LIST_PANEL_WIDTH,
        window.innerWidth - RELATED_VIDEO_LIST_PANEL_MARGIN * 2,
      );

      if (!anchor) {
        setSidePanelStyle({
          height: `calc(100vh - ${RELATED_VIDEO_LIST_PANEL_MARGIN * 2}px)`,
          left: RELATED_VIDEO_LIST_PANEL_MARGIN,
          top: RELATED_VIDEO_LIST_PANEL_MARGIN,
          width: fallbackWidth,
        });
        return;
      }

      const rect = anchor.getBoundingClientRect();
      const rightSpace =
        window.innerWidth -
        rect.right -
        RELATED_VIDEO_LIST_PANEL_GAP -
        RELATED_VIDEO_LIST_PANEL_MARGIN;
      const leftSpace =
        rect.left -
        RELATED_VIDEO_LIST_PANEL_GAP -
        RELATED_VIDEO_LIST_PANEL_MARGIN;
      const shouldPlaceRight = rightSpace >= 320 || rightSpace >= leftSpace;
      const availableWidth = Math.max(
        280,
        shouldPlaceRight ? rightSpace : leftSpace,
      );
      const width = Math.min(RELATED_VIDEO_LIST_PANEL_WIDTH, availableWidth);
      const left = shouldPlaceRight
        ? rect.right + RELATED_VIDEO_LIST_PANEL_GAP
        : Math.max(
            RELATED_VIDEO_LIST_PANEL_MARGIN,
            rect.left - RELATED_VIDEO_LIST_PANEL_GAP - width,
          );
      const top = Math.max(RELATED_VIDEO_LIST_PANEL_MARGIN, rect.top);
      const maxHeight =
        window.innerHeight - top - RELATED_VIDEO_LIST_PANEL_MARGIN;

      setSidePanelStyle({
        height: Math.max(360, Math.min(rect.height, maxHeight)),
        left,
        top,
        width,
      });
    };

    updateSidePanelPosition();
    window.addEventListener("resize", updateSidePanelPosition);
    window.addEventListener("scroll", updateSidePanelPosition, true);

    return () => {
      window.removeEventListener("resize", updateSidePanelPosition);
      window.removeEventListener("scroll", updateSidePanelPosition, true);
    };
  }, [isListModalOpen, modalVideoId]);

  if (!videos.length) return null;

  const sortedVideos = [...videos].sort(
    (left, right) => right.relevanceScore - left.relevanceScore,
  );
  const listVideos = sortedVideos.slice(0, 10);
  const modalVideo =
    sortedVideos.find((video) => video.videoId === modalVideoId) ?? null;
  const modalVideoTitle = modalVideo
    ? decodeHtmlEntities(modalVideo.title)
    : "";
  const modalVideoChannelTitle = modalVideo
    ? decodeHtmlEntities(modalVideo.channelTitle)
    : "";

  return (
    <div className="mt-4 space-y-3">
      <button
        type="button"
        onClick={() => setIsListModalOpen(true)}
        className="flex min-h-9 w-full items-center justify-center gap-1 rounded-md border border-cyan-100/15 bg-cyan-200/10 px-3 py-2 text-xs font-bold leading-4 text-cyan-50 transition hover:border-cyan-100/25 hover:bg-cyan-200/16"
      >
        <PlayCircle className="h-3.5 w-3.5" />
        관련 영상 {listVideos.length}개 보기
      </button>
      {isListModalOpen && typeof document !== "undefined"
        ? createPortal(
            <aside
              className="fixed z-[70] flex flex-col overflow-hidden rounded-xl border border-white/14 bg-slate-950 shadow-[0_22px_60px_rgba(0,0,0,0.48)]"
              style={sidePanelStyle}
              role="dialog"
              aria-modal="false"
              aria-label="관련 영상 더보기"
            >
              <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3">
                <div>
                  <p className="text-sm font-bold leading-5 text-white">
                    관련 영상 더보기
                  </p>
                  <p className="mt-0.5 text-xs leading-4 text-white/58">
                    관련도순으로 최대 10개
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsListModalOpen(false)}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-white/75 transition hover:bg-white/12 hover:text-white"
                  aria-label="관련 영상 목록 닫기"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="themed-scrollbar min-h-0 flex-1 overflow-y-auto p-4">
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
                  {listVideos.map((video, index) => {
                    const title = decodeHtmlEntities(video.title);
                    const channelTitle = decodeHtmlEntities(video.channelTitle);

                    return (
                      <section
                        key={`related-video-list-${video.videoId}`}
                        className="overflow-hidden rounded-lg border border-cyan-100/14 bg-white/[0.04]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setIsListModalOpen(false);
                            setModalVideoId(video.videoId);
                          }}
                          className="group block w-full text-left"
                          aria-label={`${title} 확대 재생`}
                        >
                          <span className="relative block aspect-video overflow-hidden bg-slate-900">
                            {video.thumbnailUrl ? (
                              <span
                                className="absolute inset-0 bg-cover bg-center"
                                style={{
                                  backgroundImage: `url(${video.thumbnailUrl})`,
                                }}
                              />
                            ) : (
                              <span className="absolute inset-0 bg-cyan-950/70" />
                            )}
                            <span className="absolute inset-0 bg-black/16" />
                            <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-xs font-bold leading-4 text-white">
                              {index + 1}
                            </span>
                          </span>
                          <span className="flex min-h-[5.75rem] gap-2 p-2.5 pb-1.5">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-cyan-200/14 text-[0.68rem] font-bold text-cyan-50">
                              {channelTitle.slice(0, 1) || "Y"}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="line-clamp-2 text-xs font-bold leading-5 text-white group-hover:text-cyan-100">
                                {title}
                              </span>
                              <span className="mt-1 block truncate text-[0.7rem] leading-4 text-white/58">
                                {channelTitle}
                              </span>
                              <span className="mt-1 block text-[0.68rem] font-bold leading-4 text-cyan-50/66">
                                관련도 {Math.round(video.relevanceScore * 100)}%
                              </span>
                            </span>
                          </span>
                        </button>
                        <div className="flex justify-end px-2.5 pb-2.5">
                          <a
                            href={video.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-7 shrink-0 items-center justify-center gap-1 rounded-md border border-white/10 bg-white/[0.06] px-2 py-1 text-[0.68rem] font-bold leading-4 text-white/76 transition hover:bg-white/10 hover:text-white"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            바로가기
                          </a>
                        </div>
                      </section>
                    );
                  })}
                </div>
              </div>
            </aside>,
            document.body,
          )
        : null}
      {modalVideo && typeof document !== "undefined"
        ? createPortal(
            <aside
              className="fixed z-[75] flex flex-col overflow-hidden rounded-xl border border-white/14 bg-slate-950 shadow-[0_22px_60px_rgba(0,0,0,0.5)]"
              style={sidePanelStyle}
              role="dialog"
              aria-modal="false"
              aria-label={`${modalVideoTitle} 영상 재생`}
            >
              <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold leading-5 text-white">
                    영상 재생 중
                  </p>
                  <p className="mt-0.5 truncate text-xs leading-4 text-white/58">
                    도우미에게 계속 물어볼 수 있어요.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalVideoId(null)}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-white/75 transition hover:bg-white/12 hover:text-white"
                  aria-label="영상 재생 패널 닫기"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="themed-scrollbar min-h-0 flex-1 overflow-y-auto">
                <div className="border-b border-white/10 px-4 py-3">
                  <p className="line-clamp-2 text-sm font-bold leading-5 text-white">
                    {modalVideoTitle}
                  </p>
                  <p className="mt-1 truncate text-xs leading-4 text-white/58">
                    {modalVideoChannelTitle}
                  </p>
                </div>
                <div className="bg-black">
                  <div className="aspect-video w-full">
                    <iframe
                      className="h-full w-full"
                      src={buildYoutubeEmbedSrc(modalVideo.embedUrl, true)}
                      title={modalVideoTitle}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <p className="min-w-0 text-xs leading-4 text-white/56">
                    재생이 안 되면 YouTube에서 열어주세요.
                  </p>
                  <a
                    href={modalVideo.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/10 bg-white/[0.06] px-2.5 py-1.5 text-xs font-bold leading-4 text-white/78 transition hover:bg-white/10 hover:text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    YouTube
                  </a>
                </div>
              </div>
            </aside>,
            document.body,
          )
        : null}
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
                  <p className="mt-0.5 line-clamp-2 break-keep text-[0.66rem] leading-[0.875rem] text-cyan-50/58">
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
  onRelatedVideoPlaybackStateChange,
  relatedVideoPlaybackRequest,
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
                  className="flex min-h-6 flex-col gap-2"
                  role="status"
                  aria-label="챗봇 응답 작성 중"
                >
                  {message.text.trim() ? (
                    <p className="whitespace-pre-wrap break-keep text-sm leading-6 text-white/82">
                      {message.text}
                    </p>
                  ) : null}
                  <div className="flex h-6 items-center gap-1.5">
                    {[0, 1, 2].map((dot) => (
                      <span
                        key={dot}
                        className="h-2 w-2 animate-pulse rounded-full bg-white/70"
                        style={{ animationDelay: `${dot * 140}ms` }}
                      />
                    ))}
                  </div>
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
                    <ChatbotRelatedVideoList
                      messageId={message.id}
                      onPlaybackStateChange={onRelatedVideoPlaybackStateChange}
                      playbackRequest={relatedVideoPlaybackRequest}
                      videos={message.relatedVideos}
                    />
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
