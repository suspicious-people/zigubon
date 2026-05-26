"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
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
  ChatDinnerMenuEasterEgg,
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
              className="flex min-h-[6.7rem] flex-col rounded-lg border border-cyan-100/14 bg-slate-950/44 p-2"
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
              <div className="mt-auto space-y-1 pt-1.5">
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
                    className="block min-h-7 w-full whitespace-pre-line break-keep rounded-md border border-white/10 bg-white/[0.07] px-2 py-1 text-left text-[0.68rem] font-bold leading-[0.875rem] text-white/84 transition hover:border-cyan-200/35 hover:bg-cyan-200/13 hover:text-white"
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

function playDinnerMenuTones() {
  if (typeof window === "undefined") {
    return;
  }

  const AudioContextConstructor =
    window.AudioContext ??
    (window as typeof window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioContextConstructor) {
    return;
  }

  try {
    const audioContext = new AudioContextConstructor();
    const startAt = audioContext.currentTime;
    const tones = [
      { delay: 0.18, frequency: 720 },
      { delay: 0.42, frequency: 850 },
      { delay: 0.68, frequency: 680 },
      { delay: 0.96, frequency: 910 },
      { delay: 1.28, frequency: 760 },
      { delay: 1.78, frequency: 1040 },
    ];

    for (const tone of tones) {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const toneStart = startAt + tone.delay;
      const toneEnd = toneStart + 0.08;

      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(tone.frequency, toneStart);
      gain.gain.setValueAtTime(0.0001, toneStart);
      gain.gain.exponentialRampToValueAtTime(0.06, toneStart + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, toneEnd);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(toneStart);
      oscillator.stop(toneEnd + 0.02);
    }

    window.setTimeout(() => {
      void audioContext.close().catch(() => {});
    }, 2300);
  } catch {
    // Browsers can block synthesized audio; the visual effect still runs.
  }
}

type DinnerMenuDirection = "L" | "R";
type DinnerMenuPoint = {
  x: number;
  y: number;
};

function shuffleDinnerPath(path: DinnerMenuDirection[]) {
  const shuffled = [...path];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] = [
      shuffled[randomIndex],
      shuffled[index],
    ];
  }
  return shuffled;
}

function createDinnerPathForTargetSlot(slot: number, binCount: number) {
  const rowCount = binCount - 1;
  const rightCount = Math.max(0, Math.min(rowCount, slot - 1));
  const leftCount = rowCount - rightCount;
  const path: DinnerMenuDirection[] = [
    ...Array<DinnerMenuDirection>(rightCount).fill("R"),
    ...Array<DinnerMenuDirection>(leftCount).fill("L"),
  ];

  return shuffleDinnerPath(path);
}

function createDinnerWaypoints(path: DinnerMenuDirection[], slotCount: number) {
  const points: DinnerMenuPoint[] = [];
  const stepX = 100 / slotCount;
  const rowCount = path.length;
  const startY = 12;
  const endY = 88;
  const stepY = (endY - startY) / Math.max(1, rowCount - 1);

  let currentX = 50;
  let currentY = -4; // Ball starts slightly above the board

  points.push({ x: currentX, y: currentY });

  // Hit Row 0 peg
  currentY = startY;
  points.push({ x: currentX, y: currentY });

  path.forEach((direction, index) => {
    const nextY = startY + (index + 1) * stepY;
    const nextX = currentX + (direction === "R" ? stepX / 2 : -stepX / 2);

    const peakX = (currentX + nextX) / 2;
    const peakY = currentY - 2.5; // Arc peak (bounce up)

    points.push({ x: peakX, y: peakY }); // Arc peak
    points.push({ x: nextX, y: nextY }); // Hit next peg/level

    currentX = nextX;
    currentY = nextY;
  });

  // Finally drop off the board into the slot
  points.push({ x: currentX, y: 110 });

  return points;
}

function createDinnerPegs(slotCount: number) {
  const rowCount = Math.max(1, slotCount - 1);
  const stepX = 100 / slotCount;
  const startY = 12;
  const endY = 88;
  const stepY = (endY - startY) / Math.max(1, rowCount - 1);

  return Array.from({ length: rowCount }, (_, rowIndex) => {
    const pegCount = rowIndex + 1;
    return Array.from({ length: pegCount }, (_, columnIndex) => ({
      left: 50 + (columnIndex - rowIndex / 2) * stepX,
      top: startY + rowIndex * stepY,
    }));
  }).flat();
}

function createDinnerBallKeyframes(points: DinnerMenuPoint[]) {
  const lastIndex = Math.max(1, points.length - 1);

  return points
    .map((point, index) => {
      const progress = (index / lastIndex) * 100;
      let timing = "linear";

      if (index < lastIndex) {
        const nextPoint = points[index + 1];
        if (nextPoint.y > point.y) {
          // falling down: ease-in
          timing = "cubic-bezier(0.4, 0, 1, 1)";
        } else {
          // bouncing up: ease-out
          timing = "cubic-bezier(0, 0, 0.2, 1)";
        }
      }

      // Slightly shrink ball when it hits a peg to simulate squish
      const scale =
        index > 0 && index < lastIndex - 1 && index % 2 !== 0 ? 0.85 : 1;

      return `${progress.toFixed(
        2,
      )}% { left: ${point.x}%; top: ${point.y}%; transform: translate(-50%, -50%) scale(${scale}); animation-timing-function: ${timing}; }`;
    })
    .join("\n");
}

function DinnerMenuEasterEgg({
  payload,
}: {
  payload: ChatDinnerMenuEasterEgg;
}) {
  const [isOpen, setIsOpen] = useState(true);
  const [isComplete, setIsComplete] = useState(false);
  const slotCount = payload.menus.length;
  const selectedIndex = Math.max(
    0,
    payload.menus.findIndex((menu) => menu === payload.selectedMenu),
  );
  const selectedSlot = selectedIndex + 1;

  const plinkoPath = useMemo(
    () => createDinnerPathForTargetSlot(selectedSlot, slotCount),
    [selectedSlot, slotCount],
  );
  const waypoints = useMemo(
    () => createDinnerWaypoints(plinkoPath, slotCount),
    [plinkoPath, slotCount],
  );
  const ballKeyframes = useMemo(
    () => createDinnerBallKeyframes(waypoints),
    [waypoints],
  );
  const pegs = useMemo(() => createDinnerPegs(slotCount), [slotCount]);

  const hitMarks = useMemo(() => {
    const lastIndex = Math.max(1, waypoints.length - 1);
    const duration = 5.2; // 50% slower -> double duration
    return waypoints
      .map((point, index) => {
        if (index === 0 || index >= waypoints.length - 2) return null;
        // hits are odd indices (1, 3, 5...)
        if (index % 2 !== 0) {
          const progress = index / lastIndex;
          return {
            point,
            delay: progress * duration,
          };
        }
        return null;
      })
      .filter(
        (mark): mark is { point: DinnerMenuPoint; delay: number } =>
          mark !== null,
      );
  }, [waypoints]);

  const fireworks = useMemo(
    () =>
      Array.from({ length: 64 }, (_, index) => { // increased particle count
        const color = ["#fff4c2", "#ffcf5c", "#ef4444", "#38bdf8", "#a7f3d0"][
          index % 5
        ];
        return {
          color,
          delay: `${index * 12}ms`,
          left: `${((selectedIndex + 0.5) / slotCount) * 100}%`,
          top: `95%`,
          x: `${Math.cos(index * 2.3) * (60 + (index % 5) * 25)}px`, // larger spread
          y: `${Math.sin(index * 2.3) * (60 + (index % 4) * 30)}px`, // larger spread
        };
      }),
    [selectedIndex, slotCount],
  );

  useEffect(() => {
    if (!isOpen) return;

    setIsComplete(false);
    playDinnerMenuTones();

    const timerId = window.setTimeout(() => {
      setIsComplete(true);
    }, 5200); // Wait 5.2 seconds for the slower ball

    return () => {
      window.clearTimeout(timerId);
    };
  }, [isOpen, payload.selectedMenu]);

  useEffect(() => {
    if (!isOpen || typeof window === "undefined") return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || typeof document === "undefined") return;

    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = overflow;
    };
  }, [isOpen]);

  const reopenButton = (
    <button
      type="button"
      onClick={() => setIsOpen(true)}
      className="mt-3 inline-flex min-h-8 items-center justify-center rounded-md border border-amber-200/20 bg-amber-300/10 px-3 py-1.5 text-xs font-bold leading-4 text-amber-50 transition hover:bg-amber-300/18"
    >
      메뉴게임 다시 보기
    </button>
  );

  if (!isOpen || typeof document === "undefined") {
    return reopenButton;
  }

  return (
    <>
      {reopenButton}
      {createPortal(
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/40 p-3 backdrop-blur-sm sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="보니 저녁 메뉴게임"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setIsOpen(false);
            }
          }}
        >
          <style>{`
          @keyframes boni-menu-ball-drop {
            ${ballKeyframes}
          }
          @keyframes boni-menu-ting {
            0%, 10% { transform: translate(-50%, -50%) scale(0.45); opacity: 0; border-width: 3px; }
            22% { transform: translate(-50%, -50%) scale(0.65); opacity: 1; border-width: 3px; }
            100% { transform: translate(-50%, -50%) scale(2.5); opacity: 0; border-width: 0px; }
          }
          @keyframes boni-menu-firework {
            0% { opacity: 0; transform: translate(0, 0) scale(0.2); }
            12% { opacity: 1; }
            100% { opacity: 0; transform: translate(var(--firework-x), var(--firework-y)) scale(2); }
          }
          @keyframes boni-menu-slot-win {
            0%, 76% { border-color: rgba(255,255,255,0.12); background: rgba(255,255,255,0.06); box-shadow: none; }
            100% { border-color: rgba(125, 211, 252, 0.78); background: rgba(14, 165, 233, 0.22); box-shadow: 0 0 28px rgba(56, 189, 248, 0.4), inset 0 0 0 1px rgba(255,255,255,0.18); }
          }
          .boni-menu-ball { animation: boni-menu-ball-drop 5.2s cubic-bezier(0.4, 0, 1, 1) forwards; }
          .boni-menu-ting { animation: boni-menu-ting 600ms ease-out both; }
          .boni-menu-firework { animation: boni-menu-firework 1400ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
          .boni-menu-selected-slot { animation: boni-menu-slot-win 5.2s ease-out forwards; }
      `}</style>
          <section className="relative flex max-h-[96vh] w-full max-w-[50rem] flex-col overflow-hidden rounded-2xl border border-cyan-200/20 bg-slate-950/95 text-white shadow-[0_26px_70px_rgba(2,6,23,0.7)] backdrop-blur-xl">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(56,189,248,0.12),transparent_45%),linear-gradient(180deg,rgba(14,165,233,0.05),transparent_40%)]" />

            {/* Header */}
            <div className="relative z-10 flex shrink-0 items-start justify-between border-b border-white/5 px-4 py-3 sm:px-6">
              <div>
                <p className="text-sm font-black leading-5 text-cyan-50">
                  오늘 저녁 메뉴게임
                </p>
                <p className="mt-0.5 text-xs font-bold leading-4 text-white/56">
                  {slotCount}개 메뉴 중 하나를 고르는 중
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-white/72 transition hover:bg-white/12 hover:text-white"
                aria-label="저녁 메뉴게임 닫기"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Game Board & Slots inside a single scrollable container */}
            <div className="themed-scrollbar relative z-10 flex min-h-0 flex-1 flex-col overflow-x-auto overflow-y-auto px-4 pb-4 pt-4 sm:px-6">
              <div className="min-w-[45rem]">
                {/* Plinko Board Area */}
                <div className="relative h-[22rem] shrink-0 overflow-hidden rounded-t-xl border border-x-cyan-100/10 border-t-cyan-100/10 bg-slate-900/60 sm:h-[26rem]">
                  <div className="absolute inset-0 bg-[linear-gradient(rgba(14,165,233,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(14,165,233,0.03)_1px,transparent_1px)] bg-[size:16px_16px]" />
                  <div className="absolute inset-x-0 top-0 h-24 bg-[radial-gradient(circle_at_50%_0%,rgba(56,189,248,0.15),transparent_70%)]" />

                  <div
                    className="boni-menu-ball absolute left-1/2 top-0 z-20 flex h-4 w-4 items-center justify-center rounded-full bg-white shadow-[0_0_16px_4px_rgba(56,189,248,0.8),inset_0_-2px_4px_rgba(14,165,233,0.8)]"
                    aria-hidden="true"
                  />

                  {pegs.map((peg, index) => (
                    <span
                      key={`dinner-peg-${index}`}
                      className="absolute z-10 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-100/30 bg-cyan-100 shadow-[0_0_10px_1px_rgba(34,211,238,0.5)]"
                      style={{
                        left: `${peg.left}%`,
                        top: `${peg.top}%`,
                      }}
                      aria-hidden="true"
                    />
                  ))}

                  {hitMarks.map((mark, index) => (
                    <span
                      key={`dinner-ting-${index}`}
                      className="boni-menu-ting pointer-events-none absolute z-10 h-6 w-6 rounded-full border border-cyan-300/80 opacity-0"
                      style={{
                        animationDelay: `${mark.delay}s`,
                        left: `${mark.point.x}%`,
                        top: `${mark.point.y}%`,
                      }}
                      aria-hidden="true"
                    />
                  ))}

                  {isComplete
                    ? fireworks.map((item, index) => (
                        <span
                          key={`dinner-firework-${index}`}
                          className="boni-menu-firework absolute z-30 h-3.5 w-3.5 rounded-full"
                          style={
                            {
                              "--firework-x": item.x,
                              "--firework-y": item.y,
                              backgroundColor: item.color,
                              boxShadow: `0 0 12px 2px ${item.color}`,
                              animationDelay: item.delay,
                              left: item.left,
                              top: item.top,
                            } as CSSProperties
                          }
                          aria-hidden="true"
                        />
                      ))
                    : null}
                </div>

                {/* Slots Area */}
                <div
                  className="relative z-20 flex w-full"
                  aria-label="저녁 메뉴 슬롯"
                >
                  {payload.menus.map((menu, index) => {
                    const isSelected = menu === payload.selectedMenu;

                    return (
                      <div key={`dinner-menu-${menu}`} className="flex-1">
                        <div
                          className={cn(
                            "mx-px flex h-16 flex-col items-center justify-center rounded-b-lg border-x border-b px-0.5 text-center leading-4 transition",
                            isSelected
                              ? "boni-menu-selected-slot border-cyan-100/18 bg-white/[0.06] text-cyan-50"
                              : "border-white/10 bg-white/[0.045] text-white/60",
                          )}
                        >
                          <span className="text-[0.64rem] font-bold opacity-60">
                            {index + 1}
                          </span>
                          <span className="mt-0.5 w-full overflow-hidden text-ellipsis whitespace-nowrap px-1 text-[0.8rem] font-black">
                            {menu}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="relative z-10 flex shrink-0 items-center justify-between gap-3 border-t border-white/5 px-4 py-3 sm:px-6">
              <div className="flex min-w-0 flex-1 items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] px-3 py-2 text-center text-cyan-50">
                <span className="mr-2 text-xs font-bold leading-4 opacity-80">
                  오늘의 선택:
                </span>
                <span className="truncate text-lg font-black leading-6">
                  {isComplete ? payload.selectedMenu : "고르는 중..."}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.08] px-4 text-sm font-black text-white/80 transition hover:bg-white/12 hover:text-white"
              >
                닫기
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )}
    </>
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
      className="hidden-scrollbar flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4"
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
                  ? "max-w-[calc(100%-4rem)]"
                  : message.easterEgg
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
                  {message.easterEgg?.type === "dinner-menu" ? (
                    <DinnerMenuEasterEgg payload={message.easterEgg} />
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
