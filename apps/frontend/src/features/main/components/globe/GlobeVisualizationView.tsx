"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import dynamic from "next/dynamic";
import {
  ChevronDown,
  ExternalLink,
  Globe2,
  Loader2,
  Map as MapIcon,
  X,
} from "lucide-react";
import type { GlobeMethods } from "react-globe.gl";
import * as THREE from "three";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/action/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlay/tooltip";
import {
  GlobeBottomGuide,
  GlobeCountrySidebar,
  GlobeDateNavigator,
  GlobeHoverInfoCard,
  GlobeIssuePanelSection,
} from "@/features/main/components/globe/panels";
import {
  EARTH_SURFACE_SHININESS,
  EARTH_SURFACE_SPECULAR_COLOR,
  GLOBE_BACKGROUND_URL,
  GLOBE_BUMP_TEXTURE_URL,
  GLOBE_DAY_TEXTURE_HIGH_RES_URL,
  GLOBE_DAY_TEXTURE_PREVIEW_URL,
  GLOBE_NIGHT_TEXTURE_HIGH_RES_URL,
  GLOBE_NIGHT_TEXTURE_PREVIEW_URL,
  MAP_GLOBE_CENTER_ENTRY_ZOOM,
  MAP_LAYER_TYPE,
  MAP_PLACE_ENTRY_ZOOM,
  NIGHT_LIGHT_INTENSITY,
  SUN_DIRECTIONAL_LIGHT_INTENSITY,
  SUN_DISTANCE_ALTITUDE,
  SUN_LIGHT_DISTANCE_MULTIPLIER,
  SUN_SPRITE_URL,
  TERMINATOR_SMOOTHNESS,
} from "@/features/main/components/globe/lib/globe-view.constants";
import {
  LANDING_APPROACH_DURATION_MS,
  LANDING_VIEW_READY_EVENT,
} from "@/features/landing/lib/landing.constants";
import type {
  GoogleMapCenter,
  GoogleMapConstructor,
  GoogleMapInstance,
  GoogleMapLibrary,
  GoogleMapMarkerConstructor,
  GoogleMapMarkerLike,
  GoogleMapsEventListener,
  GoogleMarkerLibrary,
} from "@/features/main/components/globe/lib/globe-view.google-map";
import {
  createSunGlowTexture,
  disposeSunGroup,
  getSubsolarCoordinates,
} from "@/features/main/components/globe/lib/globe-view.sun";
import type {
  CountryFeature,
  CountryIssueData,
  CountryOutlinePath,
  GlobePathPoint,
  IssueSummaryGenerationState,
  IssueData,
  LabelData,
  PlaceSearchResult,
} from "@/features/main/components/globe/lib/globe.types";
import {
  getRelatedCountryLinkTone,
  normalizeCountryIso2,
  type RelatedCountryInfo,
  type RenderPolygonFeature,
} from "@/features/main/components/globe/lib/globeVisualization.shared";
import { answerIssueQuestion } from "@/features/main/components/chatbot/ai/chatbot.qa.api";
import { getPipelineRunTimeline } from "@/features/issue/service";
import type { PipelineRun } from "@/features/issue/types";
import { useUiStore } from "@/store/ui-store";

const Globe = dynamic(() => import("react-globe.gl"), { ssr: false });
const HIGH_RES_TEXTURE_FADE_MS = 700;
const GOOGLE_MAPS_SCRIPT_ID = "google-maps-js-sdk";

/*
import {
  BadgeHelp,
  FlaskConical,
  Landmark,
  LineChart,
  Network,
  UsersRound,
} from "lucide-react";
import {
  COMMON_ISSUE_CATEGORY_ORDER,
  getIssueCategoryMeta,
  normalizeIssueCategory,
  type CommonIssueCategory,
} from "@/features/issue/category";

const ISSUE_CATEGORY_ICON_BY_VALUE = {
  POLITICS: Landmark,
  ECONOMY: LineChart,
  TECH_SCIENCE: FlaskConical,
  WORLD: Globe2,
  SOCIETY: UsersRound,
  OTHER: BadgeHelp,
} satisfies Record<CommonIssueCategory, typeof Landmark>;
*/

type LandingReadyWindow = Window & {
  __zigubonLandingViewReady?: boolean;
};

function createSolidTexture(red: number, green: number, blue: number) {
  const texture = new THREE.DataTexture(
    new Uint8Array([red, green, blue, 255]),
    1,
    1,
    THREE.RGBAFormat,
  );
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  return texture;
}

function formatLocalDateIso(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatLocalDateTimeIso(date: Date) {
  const hours = String(date.getHours()).padStart(2, "0");
  const offsetMinutes = -date.getTimezoneOffset();
  const offsetSign = offsetMinutes >= 0 ? "+" : "-";
  const absoluteOffsetMinutes = Math.abs(offsetMinutes);
  const offsetHours = String(Math.floor(absoluteOffsetMinutes / 60)).padStart(
    2,
    "0",
  );
  const offsetMinuteText = String(absoluteOffsetMinutes % 60).padStart(2, "0");

  return `${formatLocalDateIso(date)}T${hours}:00:00${offsetSign}${offsetHours}:${offsetMinuteText}`;
}

/*
function GlobeIssueCategoryFilterPreview({
  issues,
  isVisible,
  resetKey,
  rightPanelWidthCss,
}: {
  issues: IssueData[];
  isVisible: boolean;
  resetKey: string | null;
  rightPanelWidthCss: string;
}) {
  const [activeCategory, setActiveCategory] = useState<
    CommonIssueCategory | "ALL"
  >("ALL");
  const topIssues = useMemo(() => issues.slice(0, 10), [issues]);
  const categoryCounts = useMemo(() => {
    const counts = new Map<CommonIssueCategory, number>();

    topIssues.forEach((issue) => {
      const category = normalizeIssueCategory({
        title: issue.title,
        summary: issue.summary,
        keywords: issue.keywords,
      });

      counts.set(category, (counts.get(category) ?? 0) + 1);
    });

    return counts;
  }, [topIssues]);
  const visibleCategories = useMemo(
    () =>
      COMMON_ISSUE_CATEGORY_ORDER.filter(
        (category) => (categoryCounts.get(category) ?? 0) > 0,
      ),
    [categoryCounts],
  );

  useEffect(() => {
    setActiveCategory("ALL");
  }, [resetKey]);

  if (!isVisible || visibleCategories.length <= 1) return null;

  return (
    <div
      className="pointer-events-auto absolute top-24 z-40 max-w-[34rem] rounded-xl border border-cyan-100/14 bg-slate-950/48 px-2.5 py-2 shadow-[0_18px_42px_rgba(2,6,23,0.28)] backdrop-blur-md"
      style={{
        right: `calc(${rightPanelWidthCss} + 2rem)`,
        maxWidth: `min(34rem, calc(100vw - ${rightPanelWidthCss} - 4rem))`,
      }}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setActiveCategory("ALL")}
          className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-bold leading-none transition-colors ${
            activeCategory === "ALL"
              ? "border-cyan-200/45 bg-cyan-300/18 text-cyan-50 shadow-[0_0_16px_rgba(103,232,249,0.16)]"
              : "border-white/12 bg-white/[0.045] text-white/58 hover:border-white/24 hover:text-white/82"
          }`}
          aria-pressed={activeCategory === "ALL"}
        >
          <Network className="h-3 w-3" aria-hidden="true" />
          TOP10
          <span className="text-white/45">{topIssues.length}</span>
        </button>
        {visibleCategories.map((category) => {
          const meta = getIssueCategoryMeta(category);
          const Icon = ISSUE_CATEGORY_ICON_BY_VALUE[category];
          const isActive = activeCategory === category;

          return (
            <button
              key={category}
              type="button"
              onClick={() => setActiveCategory(category)}
              className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-bold leading-none transition-colors ${
                isActive
                  ? meta.toneClassName
                  : "border-white/12 bg-white/[0.045] text-white/58 hover:border-white/24 hover:text-white/82"
              }`}
              aria-pressed={isActive}
            >
              <Icon className="h-3 w-3" aria-hidden="true" />
              {meta.shortLabel}
              <span className={isActive ? "text-white/70" : "text-white/45"}>
                {categoryCounts.get(category)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
*/

type GlobeVisualizationViewProps = {
  isLanding: boolean;
  landingVariant: "default" | "home";
  landingApproachActive: boolean;
  hideInterface: boolean;
  hoverD: RenderPolygonFeature | null;
  hoverCountryIso2: string | null;
  hoverLayer: "country" | "issue" | "subIssue";
  hoverTitle: string;
  hoverSubtitle: string;
  globeStageRef: MutableRefObject<HTMLDivElement | null>;
  globeCanvasWidth: number;
  totalGlobeShiftPx: number;
  isLoaded: boolean;
  viewportHeight: number;
  globeRef: MutableRefObject<GlobeMethods | undefined>;
  displayPolygons: RenderPolygonFeature[];
  getPolygonCapColor: (d: object) => string;
  getPolygonSideColor: (d: object) => string;
  getPolygonStrokeColor: (d: object) => string;
  getPolygonAltitude: (d: object) => number;
  countryOutlinePaths: CountryOutlinePath[];
  getCountryOutlinePathColor: (d: object) => string;
  getCountryOutlinePathStroke: (d: object) => number;
  pathTransitionDuration: number;
  onPolygonHover: (d: object | null) => void;
  onPolygonClick: (d: object) => void;
  onGlobeBackgroundClick: () => void;
  onZoom: (pov: { lat: number; lng: number; altitude: number }) => void;
  displayLabels: LabelData[];
  renderCountryLabelElement: (d: object) => HTMLDivElement;
  selectedPlace: PlaceSearchResult | null;
  isIssuePanelOpen: boolean;
  selectedCountry: CountryFeature | null;
  selectedCountryIssue: CountryIssueData | null;
  selectedIssue: IssueData | null;
  panelSelectedIssueId: string | null;
  panelSelectedSubIssueId: string | null;
  rightPanelWidthCss: string;
  panelIssueSummary: string;
  panelBackgroundKnowledge: string;
  panelSummaryGenerationState: IssueSummaryGenerationState;
  panelPersonalizedImpact: string;
  relatedCountries: RelatedCountryInfo[];
  relatedCountryGenerationState: IssueSummaryGenerationState;
  isRelatedCountryLinkViewOpen: boolean;
  requestedRelatedCountryPerspectiveIso: string | null;
  getLocalizedCountryName: (country: CountryFeature) => string;
  onCloseRightPanel: () => void;
  onIssueSelect: (issueId: string) => void;
  onIssueDrillDown: (issueId: string) => void;
  onSubIssueSelect: (subIssueId: string) => void;
  onArticleTitlesRefresh?: () => void;
  onRelatedCountryLinkViewToggle: () => void;
  onRelatedCountryPerspectiveOpen: (countryIso: string) => void;
  onRelatedCountryPerspectiveClose: () => void;
  onBackFromDetail: () => void;
  onReturnToTop10: () => void;
  isDetailMode: boolean;
  isSubIssueZoomLevel: boolean;
  subIssueViewMode: "zoom" | "drilldown" | null;
  countryQuery: string;
  filteredCountries: CountryFeature[];
  placeQuery: string;
  placeResults: PlaceSearchResult[];
  selectedPlaceId: string | null;
  isPlaceSearching: boolean;
  placeSearchError: string | null;
  selectedCountryIso: string | null;
  hoveredCountryIso: string | null;
  isFocusTransitioning: boolean;
  onQueryChange: (query: string) => void;
  onPlaceQueryChange: (query: string) => void;
  onPlaceSearch: () => void;
  onPlaceFocus: (place: PlaceSearchResult) => void;
  onCountryHover: (country: CountryFeature) => void;
  onCountryLeave: () => void;
  onCountryFocus: (country: CountryFeature) => void;
  onMapZoomOutToGlobe: (center?: { lat: number; lng: number }) => void;
  zoomAltitude: number;
  mapCenter: { lat: number; lng: number };
};

type PerspectiveOverlayState =
  | { status: "idle"; answer: null; answerSections: []; sources: [] }
  | { status: "loading"; answer: null; answerSections: []; sources: [] }
  | {
      status: "ready";
      answer: string;
      answerSections: PerspectiveAnswerBlock[];
      sources: Array<{
        title: string;
        url: string | null;
        sourceName: string | null;
      }>;
    }
  | { status: "empty"; answer: null; answerSections: []; sources: [] }
  | {
      status: "error";
      answer: null;
      answerSections: [];
      sources: [];
      errorMessage: string;
    };

type PerspectiveAnswerBlockTone = "primary" | "evidence" | "warning" | "neutral";

type PerspectiveAnswerBlock = {
  label: string;
  body: string;
  tone: PerspectiveAnswerBlockTone;
};

function cleanPerspectiveAnswerText(value: string | null | undefined) {
  return (value ?? "")
    .split("\n")
    .map((line) => line.replace(/\s*(?:소스|출처)\s*[:：]\s*.+$/i, "").trimEnd())
    .filter((line) => !/^\s*(?:소스|출처)\s*[:：]/i.test(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function getPerspectiveBlockTone(
  kind: string | null | undefined,
  label: string,
): PerspectiveAnswerBlockTone {
  const normalizedKind = kind?.trim().toUpperCase();
  if (normalizedKind === "CONCLUSION") return "primary";
  if (normalizedKind === "EVIDENCE") return "evidence";
  if (normalizedKind === "CAUTION") return "warning";
  if (/^(근거|출처|자료|보도)$/i.test(label)) return "evidence";
  if (/^(주의|유의|한계|변수)$/i.test(label)) return "warning";
  if (/^(핵심|요약|결론|판단)$/i.test(label)) return "primary";
  return "neutral";
}

function normalizePerspectiveAnswerBlocks(
  sections:
    | Array<{
        kind?: string | null;
        label?: string | null;
        content?: string | null;
      }>
    | null
    | undefined,
): PerspectiveAnswerBlock[] {
  return (
    sections
      ?.map((section) => {
        const body = cleanPerspectiveAnswerText(section.content);
        if (!body) return null;
        const label = section.label?.trim() || "설명";
        return {
          label,
          body,
          tone: getPerspectiveBlockTone(section.kind, label),
        };
      })
      .filter((block): block is PerspectiveAnswerBlock => Boolean(block)) ?? []
  );
}

function parsePerspectiveAnswerBlocks(
  answer: string | null | undefined,
): PerspectiveAnswerBlock[] {
  const normalizedAnswer = cleanPerspectiveAnswerText(answer);
  if (!normalizedAnswer) return [];

  const labels = [
    "핵심",
    "요약",
    "결론",
    "판단",
    "근거",
    "출처",
    "자료",
    "보도",
    "주의",
    "유의",
    "한계",
    "변수",
    "영향",
    "전망",
    "시사점",
    "맥락",
  ].join("|");
  const paragraphs = normalizedAnswer
    .replace(new RegExp(`\\n(?=(${labels})\\s*[:：])`, "g"), "\n\n")
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return paragraphs.map((paragraph, index) => {
    const labelMatch = paragraph.match(/^([^:：\n]{1,16})\s*[:：]\s*([\s\S]+)$/);
    if (labelMatch) {
      const label = labelMatch[1].trim();
      return {
        label,
        body: labelMatch[2].trim(),
        tone: getPerspectiveBlockTone(null, label),
      };
    }

    return {
      label: index === 0 ? "핵심 해석" : "추가 설명",
      body: paragraph,
      tone: index === 0 ? "primary" : "neutral",
    };
  });
}

function getPerspectiveAnswerBlockTheme(tone: PerspectiveAnswerBlockTone) {
  if (tone === "primary") {
    return {
      labelClassName: "text-sky-100",
      dotClassName: "bg-sky-300",
      cardClassName:
        "border-sky-300/45 bg-sky-400/15 text-sky-50",
    };
  }

  if (tone === "evidence") {
    return {
      labelClassName: "text-emerald-100",
      dotClassName: "bg-emerald-300",
      cardClassName:
        "border-emerald-300/42 bg-emerald-400/13 text-emerald-50",
    };
  }

  if (tone === "warning") {
    return {
      labelClassName: "text-amber-100",
      dotClassName: "bg-amber-300",
      cardClassName:
        "border-amber-300/48 bg-amber-300/15 text-amber-50",
    };
  }

  return {
    labelClassName: "text-violet-100",
    dotClassName: "bg-violet-300",
    cardClassName:
      "border-violet-300/34 bg-violet-400/12 text-violet-50",
  };
}

function getPrimaryPerspectiveBlock(blocks: PerspectiveAnswerBlock[]) {
  return (
    blocks.find((block) => block.tone === "primary") ??
    blocks.find((block) => block.body.trim()) ??
    null
  );
}

function getSupportingPerspectiveBlocks(
  blocks: PerspectiveAnswerBlock[],
  primaryBlock: PerspectiveAnswerBlock | null,
) {
  return blocks.filter((block) => block !== primaryBlock);
}

function getCountryFlagIconUrl(countryCode: string | null | undefined) {
  const isoAlpha2 = normalizeCountryIso2(countryCode);
  if (!isoAlpha2) return null;

  return `/api/flags/${isoAlpha2.toLowerCase()}.png?size=icon`;
}

function getPerspectiveToneMeta(country: RelatedCountryInfo) {
  const tone = getRelatedCountryLinkTone(country);

  if (tone === "opportunity") {
    return {
      label: "기회",
      className: "border-sky-300/45 bg-sky-400/12 text-sky-100",
    };
  }
  if (tone === "risk") {
    return {
      label: "리스크",
      className: "border-rose-300/45 bg-rose-400/12 text-rose-100",
    };
  }
  if (tone === "mixed") {
    return {
      label: "혼재",
      className: "border-yellow-200/45 bg-yellow-300/12 text-yellow-100",
    };
  }

  return {
    label: "판단 보류",
    className: "border-slate-300/35 bg-slate-300/10 text-slate-100",
  };
}

function RelatedCountryPerspectiveFloatingCard({
  sourceCountryCode,
  selectedIssue,
  selectedSubIssueId,
  relatedCountry,
  anchorLabelId,
  asOf,
  onClose,
}: {
  sourceCountryCode: string | null;
  selectedIssue: IssueData | null;
  selectedSubIssueId: string | null;
  relatedCountry: RelatedCountryInfo | null;
  anchorLabelId: string | null;
  asOf: string | null | undefined;
  onClose: () => void;
}) {
  const selectedSubIssue =
    selectedIssue?.subIssues.find(
      (subIssue) => subIssue.id === selectedSubIssueId,
    ) ?? null;
  const targetTitle = selectedSubIssue?.title ?? selectedIssue?.title ?? "";
  const [state, setState] = useState<PerspectiveOverlayState>({
    status: "idle",
    answer: null,
    answerSections: [],
    sources: [],
  });
  const cardRef = useRef<HTMLElement | null>(null);
  const [cardPosition, setCardPosition] = useState({ left: 16, top: 96 });
  const [cardMaxWidth, setCardMaxWidth] = useState<number | null>(null);
  const responseCacheRef = useRef(new Map<string, PerspectiveOverlayState>());
  const requestKey = [
    sourceCountryCode,
    selectedIssue?.id,
    selectedSubIssue?.id ?? "",
    relatedCountry?.iso,
    asOf ?? "",
  ].join(":");

  useEffect(() => {
    if (!sourceCountryCode || !selectedIssue || !relatedCountry) {
      setState({
        status: "idle",
        answer: null,
        answerSections: [],
        sources: [],
      });
      return;
    }

    let cancelled = false;
    const cachedState = responseCacheRef.current.get(requestKey);
    if (cachedState) {
      setState(cachedState);
      return;
    }

    setState({
      status: "loading",
      answer: null,
      answerSections: [],
      sources: [],
    });

    answerIssueQuestion({
      countryCode: sourceCountryCode,
      issueId: selectedIssue.id,
      issueTitle: selectedIssue.title,
      subIssueId: selectedSubIssue?.id ?? null,
      subIssueTitle: selectedSubIssue?.title ?? null,
      targetCountryCode: relatedCountry.iso,
      targetCountryName: relatedCountry.name,
      question: `${targetTitle}에 대해 ${relatedCountry.name}에서는 어떻게 보는지 궁금해`,
      asOf,
    })
      .then((response) => {
        if (cancelled) return;
        const responseData = response.data;

        if (!response.success || !responseData?.answer?.trim()) {
          const nextState: PerspectiveOverlayState = {
            status: "empty",
            answer: null,
            answerSections: [],
            sources: [],
          };
          responseCacheRef.current.set(requestKey, nextState);
          setState(nextState);
          return;
        }

        const answerSections =
          normalizePerspectiveAnswerBlocks(responseData.answerSections);
        const nextState: PerspectiveOverlayState = {
          status: "ready",
          answer: cleanPerspectiveAnswerText(responseData.answer),
          answerSections: answerSections.length
            ? answerSections
            : parsePerspectiveAnswerBlocks(responseData.answer),
          sources: responseData.sources
            .filter((source) => source.url)
            .slice(0, 3),
        };
        responseCacheRef.current.set(requestKey, nextState);
        setState(nextState);
      })
      .catch((error) => {
        if (cancelled) return;
        setState({
          status: "error",
          answer: null,
          answerSections: [],
          sources: [],
          errorMessage:
            error instanceof Error
              ? error.message
              : "국가 관점 분석을 불러오지 못했습니다.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [
    asOf,
    relatedCountry,
    requestKey,
    selectedIssue,
    selectedSubIssue,
    sourceCountryCode,
    targetTitle,
  ]);

  useLayoutEffect(() => {
    if (!anchorLabelId || !relatedCountry) return;

    let frameId = 0;
    const updatePosition = () => {
      const card = cardRef.current;
      const container = card?.parentElement;
      const anchor = document.querySelector<HTMLElement>(
        `[data-globe-label-id="${anchorLabelId}"]`,
      );

      if (card && container && anchor) {
        const containerRect = container.getBoundingClientRect();
        const anchorRect = anchor.getBoundingClientRect();
        const rightPanel = container.querySelector<HTMLElement>(
          '[data-globe-right-panel="issue"]',
        );
        const rightPanelRect = rightPanel?.getBoundingClientRect();
        const hasRightPanelBoundary = Boolean(
          rightPanelRect &&
            rightPanelRect.width > 0 &&
            rightPanelRect.height > 0,
        );
        const cardHeight = card.offsetHeight || 280;
        const gap = 12;
        const inset = 16;
        const rightBoundary =
          hasRightPanelBoundary && rightPanelRect
            ? Math.max(inset * 2, rightPanelRect.left - containerRect.left - gap)
            : containerRect.width;
        const availableWidth = Math.max(260, rightBoundary - inset * 2);
        const cardWidth = Math.min(card.offsetWidth || 360, availableWidth);
        const maxLeft = Math.max(inset, rightBoundary - cardWidth - inset);
        const maxTop = Math.max(inset, containerRect.height - cardHeight - inset);
        const preferredLeft = anchorRect.right - containerRect.left + gap;
        const fallbackLeft = anchorRect.left - containerRect.left - cardWidth - gap;
        const centeredLeft = (rightBoundary - cardWidth) / 2;
        const unclampedLeft =
          hasRightPanelBoundary
            ? centeredLeft
            : preferredLeft <= maxLeft
              ? preferredLeft
              : fallbackLeft;
        const unclampedTop =
          anchorRect.top -
          containerRect.top +
          anchorRect.height / 2 -
          Math.min(44, cardHeight * 0.18);
        const nextPosition = {
          left: Math.min(maxLeft, Math.max(inset, unclampedLeft)),
          top: Math.min(maxTop, Math.max(inset, unclampedTop)),
        };

        setCardPosition((currentPosition) =>
          Math.abs(currentPosition.left - nextPosition.left) < 0.5 &&
          Math.abs(currentPosition.top - nextPosition.top) < 0.5
            ? currentPosition
            : nextPosition,
        );
        setCardMaxWidth((currentWidth) =>
          currentWidth !== null && Math.abs(currentWidth - availableWidth) < 0.5
            ? currentWidth
            : availableWidth,
        );
      }

      frameId = window.requestAnimationFrame(updatePosition);
    };

    updatePosition();
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [anchorLabelId, relatedCountry]);

  if (!relatedCountry || !selectedIssue) return null;

  const flagIconUrl = getCountryFlagIconUrl(relatedCountry.iso);
  const toneMeta = getPerspectiveToneMeta(relatedCountry);
  const relatedArticles = relatedCountry.articles ?? [];
  const displaySources =
    state.status === "ready"
      ? [
          ...state.sources.map((source) => ({
            title: source.title,
            url: source.url,
            sourceName: source.sourceName,
          })),
          ...relatedArticles.map((article) => ({
            title: article.title,
            url: article.url,
            sourceName: article.sourceName ?? article.source ?? null,
          })),
        ].filter(
          (source, index, sources) =>
            source.url &&
            sources.findIndex((candidate) => candidate.url === source.url) ===
              index,
        )
      : [];
  const primaryBlock =
    state.status === "ready"
      ? getPrimaryPerspectiveBlock(state.answerSections)
      : null;
  const primaryBlockTheme = primaryBlock
    ? getPerspectiveAnswerBlockTheme(primaryBlock.tone)
    : null;
  const supportingBlocks =
    state.status === "ready"
      ? getSupportingPerspectiveBlocks(state.answerSections, primaryBlock)
      : [];

  return (
    <section
      ref={cardRef}
      className="pointer-events-auto absolute z-50 flex max-h-[min(620px,calc(100vh-4rem))] w-[min(480px,calc(100vw-2rem))] max-w-[calc(100%-2rem)] flex-col overflow-hidden rounded-2xl border border-cyan-100/20 bg-slate-950/90 text-slate-100 ring-1 ring-cyan-100/10 backdrop-blur-xl"
      style={{
        left: cardPosition.left,
        maxWidth: cardMaxWidth ? `${cardMaxWidth}px` : undefined,
        top: cardPosition.top,
      }}
    >
      <div className="shrink-0 flex items-start gap-3 border-b border-white/10 px-4 py-3">
        {flagIconUrl ? (
          <img
            alt=""
            aria-hidden="true"
            className="mt-0.5 h-5 w-7 shrink-0 rounded-[3px] object-cover ring-1 ring-white/15"
            draggable={false}
            src={flagIconUrl}
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-bold text-white">
              {relatedCountry.name}에서 보는 이슈
            </h3>
            <span
              className={`inline-flex h-5 shrink-0 items-center rounded-full border px-2 text-[10px] font-bold leading-none ${toneMeta.className}`}
            >
              {toneMeta.label}
            </span>
          </div>
          <p className="mt-1 line-clamp-1 text-xs text-cyan-50/62">
            {targetTitle}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full border border-white/10 bg-white/[0.04] p-1.5 text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white"
          aria-label="국가 관점 닫기"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="themed-scrollbar min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-3">
        {state.status === "loading" ? (
          <div className="mt-3 flex min-h-24 items-center justify-center gap-2 rounded-xl border border-cyan-100/12 bg-cyan-300/[0.04] text-sm text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin text-cyan-100" />
            {relatedCountry.name} 관점을 분석하고 있습니다.
          </div>
        ) : state.status === "error" ? (
          <div className="mt-3 rounded-xl border border-rose-300/20 bg-rose-400/10 px-3 py-4 text-center">
            <p className="text-sm font-semibold text-rose-100">
              국가 관점 분석을 불러오지 못했습니다.
            </p>
            <p className="mt-1 text-xs text-rose-100/72">
              {state.errorMessage}
            </p>
          </div>
        ) : state.status === "empty" ? (
          <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-4 text-center text-sm text-slate-300">
            아직 정리된 국가 관점이 없습니다.
          </div>
        ) : state.status === "ready" ? (
          <div className="space-y-3">
            {primaryBlock ? (
              <section
                className={`rounded-2xl border px-4 py-3.5 shadow-[0_18px_40px_rgba(14,165,233,0.10)] ${primaryBlockTheme?.cardClassName ?? ""}`}
              >
                <p
                  className={`mb-2 flex items-center gap-2 text-[12px] font-extrabold ${primaryBlockTheme?.labelClassName ?? ""}`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${primaryBlockTheme?.dotClassName ?? ""}`}
                  />
                  {primaryBlock.label}
                </p>
                <p className="whitespace-pre-line break-words text-[15px] font-semibold leading-7 text-current">
                  {primaryBlock.body}
                </p>
              </section>
            ) : null}

            {supportingBlocks.length > 0 ? (
              <div className="space-y-2">
                {supportingBlocks.map((block, index) => {
                  const blockTheme = getPerspectiveAnswerBlockTheme(block.tone);

                  return (
                    <details
                      key={`${block.label}-${index}`}
                      className={`group min-w-0 rounded-xl border px-3 py-2.5 ${blockTheme.cardClassName}`}
                      open={block.tone === "evidence" && index === 0}
                    >
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold [&::-webkit-details-marker]:hidden">
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            aria-hidden="true"
                            className={`h-2 w-2 shrink-0 rounded-full ${blockTheme.dotClassName}`}
                          />
                          <span className="truncate">{block.label}</span>
                        </span>
                        <ChevronDown
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0 opacity-70 transition-transform group-open:rotate-180"
                        />
                      </summary>
                      <p className="mt-2 whitespace-pre-line break-words text-sm font-medium leading-6 text-current">
                        {block.body}
                      </p>
                    </details>
                  );
                })}

              </div>
            ) : null}
          </div>
        ) : null}

        {displaySources.length > 0 ? (
          <div className="mt-4 min-w-0 space-y-2 overflow-hidden">
            <p className="text-xs font-bold text-cyan-50/80">출처</p>
            {displaySources.slice(0, 5).map((source, index) => (
              <a
                key={`floating-perspective-source-${source.url}:${index}`}
                href={source.url ?? undefined}
                target="_blank"
                rel="noreferrer"
                className="group flex min-w-0 gap-2 overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs transition-colors hover:border-cyan-100/25 hover:bg-white/[0.07]"
              >
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 break-words font-medium leading-5 text-slate-100">
                    {source.title}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-slate-400">
                    {source.sourceName ?? "출처 미상"}
                  </span>
                </span>
                <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500 transition-colors group-hover:text-cyan-100" />
              </a>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function GlobeVisualizationView({
  isLanding,
  landingVariant,
  landingApproachActive,
  hideInterface,
  hoverD,
  hoverCountryIso2,
  hoverLayer,
  hoverTitle,
  hoverSubtitle,
  globeStageRef,
  globeCanvasWidth,
  totalGlobeShiftPx,
  isLoaded,
  viewportHeight,
  globeRef,
  displayPolygons,
  getPolygonCapColor,
  getPolygonSideColor,
  getPolygonStrokeColor,
  getPolygonAltitude,
  countryOutlinePaths,
  getCountryOutlinePathColor,
  getCountryOutlinePathStroke,
  pathTransitionDuration,
  onPolygonHover,
  onPolygonClick,
  onGlobeBackgroundClick,
  onZoom,
  displayLabels,
  renderCountryLabelElement,
  isIssuePanelOpen,
  selectedCountry,
  selectedCountryIssue,
  selectedIssue,
  panelSelectedIssueId,
  panelSelectedSubIssueId,
  rightPanelWidthCss,
  panelIssueSummary,
  panelBackgroundKnowledge,
  panelSummaryGenerationState,
  panelPersonalizedImpact,
  relatedCountries,
  relatedCountryGenerationState,
  isRelatedCountryLinkViewOpen,
  requestedRelatedCountryPerspectiveIso,
  getLocalizedCountryName,
  onCloseRightPanel,
  onIssueSelect,
  onIssueDrillDown,
  onSubIssueSelect,
  onArticleTitlesRefresh,
  onRelatedCountryLinkViewToggle,
  onRelatedCountryPerspectiveOpen,
  onRelatedCountryPerspectiveClose,
  onBackFromDetail,
  onReturnToTop10,
  isDetailMode,
  isSubIssueZoomLevel,
  subIssueViewMode,
  countryQuery,
  filteredCountries,
  placeQuery,
  placeResults,
  selectedPlaceId,
  isPlaceSearching,
  placeSearchError,
  selectedCountryIso,
  hoveredCountryIso,
  isFocusTransitioning,
  onQueryChange,
  onPlaceQueryChange,
  onPlaceSearch,
  onPlaceFocus,
  onCountryHover,
  onCountryLeave,
  onCountryFocus,
  onMapZoomOutToGlobe,
  zoomAltitude,
  mapCenter,
  selectedPlace,
}: GlobeVisualizationViewProps) {
  const [isMapView, setIsMapView] = useState(false);
  const [isGlobeReady, setIsGlobeReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [mapZoom, setMapZoom] = useState<number | null>(null);
  const [selectedDate, setSelectedDate] = useState(() => {
    const now = new Date();
    now.setMinutes(0, 0, 0);
    return now;
  });
  const [pipelineRuns, setPipelineRuns] = useState<PipelineRun[]>([]);
  const selectedDateTimeIso = useUiStore((state) => state.selectedDateTimeIso);
  const setSelectedDateIso = useUiStore((state) => state.setSelectedDateIso);
  const setSelectedDateTimeIso = useUiStore(
    (state) => state.setSelectedDateTimeIso,
  );
  const pendingMapDisplayMode = useUiStore(
    (state) => state.pendingMapDisplayMode,
  );
  const clearPendingMapDisplayMode = useUiStore(
    (state) => state.clearPendingMapDisplayMode,
  );
  const currentTimeFocusRequestId = useUiStore(
    (state) => state.currentTimeFocusRequestId,
  );
  const setMapDisplayMode = useUiStore((state) => state.setMapDisplayMode);
  const canShowMapView = !isLanding;
  const canUseMapView = canShowMapView;
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const googleMapRef = useRef<GoogleMapInstance | null>(null);
  const googleMarkerRef = useRef<GoogleMapMarkerLike | null>(null);
  const mapConstructorRef = useRef<GoogleMapConstructor | null>(null);
  const markerConstructorRef = useRef<GoogleMapMarkerConstructor | null>(null);
  const zoomListenerRef = useRef<GoogleMapsEventListener | null>(null);
  const onMapZoomOutToGlobeRef = useRef(onMapZoomOutToGlobe);
  const mapCenterRef = useRef(mapCenter);
  const selectedPlaceRef = useRef(selectedPlace);
  const solarTimeRef = useRef(new Date());
  const globeShaderRef = useRef<THREE.Shader | null>(null);
  const nightTextureRef = useRef<THREE.Texture | null>(null);
  const highNightTextureRef = useRef<THREE.Texture | null>(null);
  const highDayTextureRef = useRef<THREE.Texture | null>(null);
  const isHighNightTextureAppliedRef = useRef(false);
  const dayTextureFadeFrameRef = useRef<number | null>(null);
  const nightTextureFadeFrameRef = useRef<number | null>(null);
  const sunGroupRef = useRef<THREE.Group | null>(null);
  const directionalLightRef = useRef<THREE.DirectionalLight | null>(null);
  const sunDirectionRef = useRef(new THREE.Vector3(1, 0, 0));
  const transparentDayTexture = useMemo(
    () => createSolidTexture(255, 255, 255),
    [],
  );
  const blankNightTexture = useMemo(() => createSolidTexture(0, 0, 0), []);
  const mapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const solarTime = selectedDate;
  const isHomeLanding = isLanding && landingVariant === "home";
  const showInterface = !isLanding && !hideInterface;
  const selectedRelatedCountryPerspective = useMemo(
    () =>
      requestedRelatedCountryPerspectiveIso
        ? (relatedCountries.find(
            (country) => country.iso === requestedRelatedCountryPerspectiveIso,
          ) ?? null)
        : null,
    [relatedCountries, requestedRelatedCountryPerspectiveIso],
  );
  const selectedRelatedCountryPerspectiveAnchorId =
    selectedRelatedCountryPerspective && selectedIssue
      ? `related-link-target-${selectedRelatedCountryPerspective.iso}-${
          panelSelectedSubIssueId ?? selectedIssue.id
        }`
      : null;
  const mainGlobeTransform = `translate3d(-${totalGlobeShiftPx}px, 0, 0)`;
  const globeStageTransform =
    isLanding && !isHomeLanding ? "translateY(45vh)" : mainGlobeTransform;
  const globeStageTransition =
    isHomeLanding && landingApproachActive
      ? `transform ${LANDING_APPROACH_DURATION_MS}ms cubic-bezier(0.2, 0, 0.18, 1)`
      : "transform 0.85s cubic-bezier(0.22, 1, 0.36, 1)";

  useEffect(() => {
    if (!isHomeLanding || !isGlobeReady) return;

    const readyWindow = window as LandingReadyWindow;
    readyWindow.__zigubonLandingViewReady = true;
    readyWindow.dispatchEvent(new Event(LANDING_VIEW_READY_EVENT));
  }, [isGlobeReady, isHomeLanding]);

  useEffect(() => {
    let cancelled = false;
    const from = new Date();
    from.setDate(from.getDate() - 30);
    from.setHours(0, 0, 0, 0);
    const to = new Date();
    to.setHours(to.getHours() + 1, 0, 0, 0);

    getPipelineRunTimeline({
      from: formatLocalDateTimeIso(from),
      to: formatLocalDateTimeIso(to),
    })
      .then((timeline) => {
        if (cancelled) return;
        setPipelineRuns(timeline.runs);
      })
      .catch(() => {
        if (cancelled) return;
        setPipelineRuns([]);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setSelectedDateIso(formatLocalDateIso(selectedDate));
    setSelectedDateTimeIso(formatLocalDateTimeIso(selectedDate));
  }, [selectedDate, setSelectedDateIso, setSelectedDateTimeIso]);

  useEffect(() => {
    if (!currentTimeFocusRequestId || isLanding) return;

    const now = new Date();
    now.setMinutes(0, 0, 0);
    setSelectedDate(now);
  }, [currentTimeFocusRequestId, isLanding]);

  const globeMaterial = useMemo(() => {
    const material = new THREE.MeshPhongMaterial({
      color: new THREE.Color("#ffffff"),
      shininess: EARTH_SURFACE_SHININESS,
      specular: new THREE.Color(EARTH_SURFACE_SPECULAR_COLOR),
      bumpScale: 7,
    });

    material.customProgramCacheKey = () => "earth-day-night-mix-v2";
    material.onBeforeCompile = (shader: THREE.Shader) => {
      globeShaderRef.current = shader;
      shader.uniforms.highDayTexture = {
        value: highDayTextureRef.current ?? transparentDayTexture,
      };
      shader.uniforms.dayTextureMix = { value: 0 };
      shader.uniforms.nightTexture = {
        value: nightTextureRef.current ?? blankNightTexture,
      };
      shader.uniforms.highNightTexture = {
        value: highNightTextureRef.current ?? blankNightTexture,
      };
      shader.uniforms.nightTextureMix = { value: 0 };
      shader.uniforms.sunDirection = { value: sunDirectionRef.current };
      shader.uniforms.terminatorSmoothness = {
        value: TERMINATOR_SMOOTHNESS,
      };
      shader.uniforms.nightLightIntensity = {
        value: NIGHT_LIGHT_INTENSITY,
      };

      shader.vertexShader = `
        varying vec2 vGlobeUv;
        varying vec3 vWorldNormal;
      ${shader.vertexShader}`.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vGlobeUv = uv;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);`,
      );

      shader.fragmentShader = `
        uniform sampler2D highDayTexture;
        uniform float dayTextureMix;
        uniform sampler2D nightTexture;
        uniform sampler2D highNightTexture;
        uniform float nightTextureMix;
        uniform vec3 sunDirection;
        uniform float terminatorSmoothness;
        uniform float nightLightIntensity;
        varying vec2 vGlobeUv;
        varying vec3 vWorldNormal;
      ${shader.fragmentShader}`
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
          float sunFacing = dot(normalize(vWorldNormal), normalize(sunDirection));
          float dayMix = smoothstep(
            -terminatorSmoothness,
            terminatorSmoothness,
            sunFacing
          );
          vec3 highDayColor = texture2D(highDayTexture, vGlobeUv).rgb;
          diffuseColor.rgb = mix(diffuseColor.rgb, highDayColor, dayTextureMix);
          diffuseColor.rgb *= mix(0.12, 1.0, dayMix);`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          vec3 previewNightLights = texture2D(nightTexture, vGlobeUv).rgb;
          vec3 highNightLights = texture2D(highNightTexture, vGlobeUv).rgb;
          vec3 nightLights = mix(
            previewNightLights,
            highNightLights,
            nightTextureMix
          );
          totalEmissiveRadiance += nightLights * (1.0 - dayMix) * nightLightIntensity;`,
        );
    };

    return material;
  }, [blankNightTexture, transparentDayTexture]);
  const clearMapMarker = useCallback(() => {
    const marker = googleMarkerRef.current;
    if (!marker) return;
    if (typeof marker.setMap === "function") {
      marker.setMap(null);
    } else if ("map" in marker) {
      marker.map = null;
    }
    googleMarkerRef.current = null;
  }, []);

  const setMapMarker = useCallback(
    (map: GoogleMapInstance, center: GoogleMapCenter, title: string) => {
      const MarkerCtor = markerConstructorRef.current;
      if (!MarkerCtor) return;
      clearMapMarker();
      try {
        googleMarkerRef.current = new MarkerCtor({
          map,
          position: center,
          title,
        });
      } catch {
        googleMarkerRef.current = null;
      }
    },
    [clearMapMarker],
  );

  const disposeGoogleMap = useCallback(() => {
    if (zoomListenerRef.current) {
      zoomListenerRef.current.remove();
      zoomListenerRef.current = null;
    }
    clearMapMarker();
    googleMapRef.current = null;
    setMapZoom(null);
    mapContainerRef.current?.replaceChildren();
  }, [clearMapMarker]);

  const preloadGoogleMapsScript = useCallback(() => {
    if (typeof window === "undefined" || !mapsApiKey || window.google?.maps) {
      return;
    }

    const existingScript = document.getElementById(GOOGLE_MAPS_SCRIPT_ID);
    if (existingScript) return;

    const script = document.createElement("script");
    script.id = GOOGLE_MAPS_SCRIPT_ID;
    script.async = true;
    script.defer = true;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${mapsApiKey}&v=weekly&loading=async`;
    script.onerror = () =>
      setMapError("Google Maps 스크립트를 불러오지 못했습니다.");
    document.head.appendChild(script);
  }, [mapsApiKey]);

  const ensureGoogleMapConstructors = useCallback(async () => {
    const mapsApi = window.google?.maps;
    if (!mapsApi) return false;

    if (typeof mapsApi.importLibrary === "function") {
      const mapLibrary = (await mapsApi.importLibrary(
        "maps",
      )) as GoogleMapLibrary;
      if (typeof mapLibrary.Map === "function") {
        mapConstructorRef.current = mapLibrary.Map;
      }
      const markerLibrary = (await mapsApi.importLibrary(
        "marker",
      )) as GoogleMarkerLibrary;
      if (typeof markerLibrary.Marker === "function") {
        markerConstructorRef.current = markerLibrary.Marker;
      } else if (typeof markerLibrary.AdvancedMarkerElement === "function") {
        markerConstructorRef.current =
          markerLibrary.AdvancedMarkerElement as unknown as GoogleMapMarkerConstructor;
      }
    }

    if (!mapConstructorRef.current && typeof mapsApi.Map === "function") {
      mapConstructorRef.current = mapsApi.Map;
    }
    if (!markerConstructorRef.current && typeof mapsApi.Marker === "function") {
      markerConstructorRef.current = mapsApi.Marker;
    }

    return Boolean(mapConstructorRef.current);
  }, []);

  useEffect(() => {
    if (!canShowMapView) {
      setIsMapView(false);
      setMapError(null);
      setMapZoom(null);
      return;
    }
    if (selectedPlace) {
      setIsMapView(true);
    }
  }, [canShowMapView, selectedPlace]);

  useEffect(() => {
    if (!pendingMapDisplayMode) return;

    if (pendingMapDisplayMode === "globe") {
      const currentMapCenter = googleMapRef.current?.getCenter();
      setIsMapView(false);
      setMapZoom(null);
      if (currentMapCenter) {
        onMapZoomOutToGlobeRef.current({
          lat: currentMapCenter.lat(),
          lng: currentMapCenter.lng(),
        });
      } else {
        onMapZoomOutToGlobeRef.current();
      }
      clearPendingMapDisplayMode();
      return;
    }

    if (canUseMapView) {
      setIsMapView(true);
    }
    clearPendingMapDisplayMode();
  }, [canUseMapView, clearPendingMapDisplayMode, pendingMapDisplayMode]);

  useEffect(() => {
    setMapDisplayMode(isMapView ? "map" : "globe");
  }, [isMapView, setMapDisplayMode]);

  useEffect(() => {
    if (!isMapView) return;

    const controls = globeRef.current?.controls?.();
    if (!controls) return;

    controls.autoRotate = false;
    controls.autoRotateSpeed = 0;
  });

  useEffect(() => {
    onMapZoomOutToGlobeRef.current = onMapZoomOutToGlobe;
  }, [onMapZoomOutToGlobe]);

  useEffect(() => {
    mapCenterRef.current = mapCenter;
  }, [mapCenter]);

  useEffect(() => {
    selectedPlaceRef.current = selectedPlace;
  }, [selectedPlace]);

  const handleDisplayModeChange = useCallback(
    (value: string) => {
      if (value === "map") {
        if (canUseMapView) {
          setIsMapView(true);
        }
        return;
      }

      if (value !== "globe") return;

      const currentMapCenter = googleMapRef.current?.getCenter();
      setIsMapView(false);
      setMapZoom(null);
      if (currentMapCenter) {
        onMapZoomOutToGlobeRef.current({
          lat: currentMapCenter.lat(),
          lng: currentMapCenter.lng(),
        });
      } else {
        onMapZoomOutToGlobeRef.current();
      }
    },
    [canUseMapView],
  );

  useEffect(() => {
    solarTimeRef.current = solarTime;
  }, [solarTime]);

  useEffect(() => {
    return () => {
      if (dayTextureFadeFrameRef.current !== null) {
        window.cancelAnimationFrame(dayTextureFadeFrameRef.current);
      }
      if (nightTextureFadeFrameRef.current !== null) {
        window.cancelAnimationFrame(nightTextureFadeFrameRef.current);
      }
      globeMaterial.dispose();
      transparentDayTexture.dispose();
      blankNightTexture.dispose();
    };
  }, [blankNightTexture, globeMaterial, transparentDayTexture]);

  useEffect(() => {
    if (!canUseMapView || !isLoaded || !mapsApiKey) return;

    const idleWindow = window as Window & {
      requestIdleCallback?: (
        callback: () => void,
        options?: { timeout: number },
      ) => number;
      cancelIdleCallback?: (handle: number) => void;
    };

    const idleHandle = idleWindow.requestIdleCallback?.(
      () => preloadGoogleMapsScript(),
      { timeout: 2500 },
    );

    if (idleHandle !== undefined) {
      return () => idleWindow.cancelIdleCallback?.(idleHandle);
    }

    const timeoutId = window.setTimeout(preloadGoogleMapsScript, 1200);
    return () => window.clearTimeout(timeoutId);
  }, [canUseMapView, isLoaded, mapsApiKey, preloadGoogleMapsScript]);

  useEffect(() => {
    if (!canUseMapView || !isLoaded || typeof window === "undefined") return;
    if (!isMapView) {
      disposeGoogleMap();
      return;
    }
    if (!mapsApiKey) {
      setMapError(
        "NEXT_PUBLIC_GOOGLE_MAPS_API_KEY가 없어 2D 지도를 불러올 수 없습니다.",
      );
      return;
    }
    setMapError(null);

    let cancelled = false;
    const initializeMap = async (attempt = 0) => {
      if (cancelled || !mapContainerRef.current || !window.google?.maps) {
        return;
      }
      const constructorsReady = await ensureGoogleMapConstructors();
      if (cancelled) return;
      if (!constructorsReady || !mapContainerRef.current) {
        if (attempt < 50) {
          window.setTimeout(() => {
            void initializeMap(attempt + 1);
          }, 100);
        } else {
          setMapError(
            "Google Maps 초기화가 지연되고 있습니다. 새로고침 후 다시 시도해 주세요.",
          );
        }
        return;
      }

      const MapCtor = mapConstructorRef.current;
      if (!MapCtor) {
        if (attempt < 50) {
          window.setTimeout(() => {
            void initializeMap(attempt + 1);
          }, 100);
        }
        return;
      }
      if (googleMapRef.current) return;

      const currentSelectedPlace = selectedPlaceRef.current;
      const currentMapCenter = mapCenterRef.current;
      const center = currentSelectedPlace
        ? { lat: currentSelectedPlace.lat, lng: currentSelectedPlace.lng }
        : currentMapCenter;

      googleMapRef.current = new MapCtor(mapContainerRef.current, {
        center,
        zoom: currentSelectedPlace
          ? MAP_PLACE_ENTRY_ZOOM
          : MAP_GLOBE_CENTER_ENTRY_ZOOM,
        mapTypeId: MAP_LAYER_TYPE,
        fullscreenControl: false,
        mapTypeControl: false,
        streetViewControl: false,
        gestureHandling: "greedy",
        zoomControl: true,
        draggable: true,
        disableDoubleClickZoom: false,
        keyboardShortcuts: true,
        scrollwheel: true,
      });

      if (zoomListenerRef.current) {
        zoomListenerRef.current.remove();
      }
      zoomListenerRef.current = googleMapRef.current.addListener(
        "zoom_changed",
        () => {
          const zoom = googleMapRef.current?.getZoom() ?? 0;
          setMapZoom((previousZoom) =>
            previousZoom === zoom ? previousZoom : zoom,
          );
        },
      );

      if (currentSelectedPlace) {
        setMapMarker(googleMapRef.current, center, currentSelectedPlace.name);
      } else {
        clearMapMarker();
      }
    };

    const waitForGoogleMapsAndInit = (attempt = 0) => {
      if (cancelled) return;
      if (window.google?.maps) {
        void initializeMap();
        return;
      }
      if (attempt >= 50) {
        setMapError(
          "Google Maps 스크립트가 준비되지 않았습니다. 새로고침 후 다시 시도해 주세요.",
        );
        return;
      }
      window.setTimeout(() => {
        waitForGoogleMapsAndInit(attempt + 1);
      }, 100);
    };

    const loadScriptAndInit = () => {
      if (window.google?.maps) {
        void initializeMap();
        return;
      }

      const existingScript = document.getElementById(
        GOOGLE_MAPS_SCRIPT_ID,
      ) as HTMLScriptElement | null;
      if (existingScript) {
        waitForGoogleMapsAndInit();
        return;
      }

      preloadGoogleMapsScript();
      waitForGoogleMapsAndInit();
    };

    loadScriptAndInit();

    return () => {
      cancelled = true;
      disposeGoogleMap();
    };
  }, [
    canUseMapView,
    disposeGoogleMap,
    ensureGoogleMapConstructors,
    isLoaded,
    isMapView,
    mapsApiKey,
    preloadGoogleMapsScript,
  ]);

  useEffect(() => {
    const map = googleMapRef.current;
    if (!map) return;
    const center = selectedPlace
      ? { lat: selectedPlace.lat, lng: selectedPlace.lng }
      : mapCenter;
    map.setCenter(center);

    if (!selectedPlace) {
      clearMapMarker();
      return;
    }
    setMapMarker(map, center, selectedPlace.name);
  }, [clearMapMarker, mapCenter, selectedPlace, setMapMarker]);

  useEffect(() => {
    if (!isMapView) return;
    const map = googleMapRef.current;
    if (!map) return;
    const center = selectedPlace
      ? { lat: selectedPlace.lat, lng: selectedPlace.lng }
      : mapCenter;
    map.setCenter(center);
    map.setZoom(
      selectedPlace ? MAP_PLACE_ENTRY_ZOOM : MAP_GLOBE_CENTER_ENTRY_ZOOM,
    );
    const zoom =
      map.getZoom() ??
      (selectedPlace ? MAP_PLACE_ENTRY_ZOOM : MAP_GLOBE_CENTER_ENTRY_ZOOM);
    setMapZoom((previousZoom) => (previousZoom === zoom ? previousZoom : zoom));
  }, [isMapView, mapCenter, selectedPlace]);

  const syncSunState = useCallback(
    (currentDate: Date) => {
      if (!isGlobeReady || !globeRef.current) return;

      const globe = globeRef.current;
      const globeRadius = globe.getGlobeRadius();
      const { lat, lng } = getSubsolarCoordinates(currentDate);
      const sunPosition = globe.getCoords(lat, lng, SUN_DISTANCE_ALTITUDE);

      sunDirectionRef.current
        .set(sunPosition.x, sunPosition.y, sunPosition.z)
        .normalize();

      if (globeShaderRef.current) {
        (
          globeShaderRef.current.uniforms.sunDirection.value as THREE.Vector3
        ).copy(sunDirectionRef.current);
      }

      if (sunGroupRef.current) {
        sunGroupRef.current.position.set(
          sunPosition.x,
          sunPosition.y,
          sunPosition.z,
        );
      }

      if (directionalLightRef.current) {
        directionalLightRef.current.position
          .copy(sunDirectionRef.current)
          .multiplyScalar(globeRadius * SUN_LIGHT_DISTANCE_MULTIPLIER);
      }
    },
    [globeRef, isGlobeReady],
  );

  useEffect(() => {
    if (!isGlobeReady || !globeRef.current) return;

    const globe = globeRef.current;
    const ambientLight = new THREE.AmbientLight(0x7f8ea4, 0.12 * Math.PI);
    const directionalLight = new THREE.DirectionalLight(
      0xfff7df,
      SUN_DIRECTIONAL_LIGHT_INTENSITY,
    );

    directionalLightRef.current = directionalLight;
    globe.lights([ambientLight, directionalLight]);
    syncSunState(solarTimeRef.current);

    let isDisposed = false;
    const textureLoader = new THREE.TextureLoader();
    const configureTexture = (texture: THREE.Texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = globe.renderer().capabilities.getMaxAnisotropy();
      texture.needsUpdate = true;
    };
    const animateShaderMix = (
      uniformName: "dayTextureMix" | "nightTextureMix",
      frameRef: MutableRefObject<number | null>,
      onComplete: () => void,
    ) => {
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
      }

      const startedAt = performance.now();
      const step = (now: number) => {
        if (isDisposed) return;

        const progress = Math.min(
          1,
          (now - startedAt) / HIGH_RES_TEXTURE_FADE_MS,
        );
        const easedProgress = 1 - Math.pow(1 - progress, 3);
        if (globeShaderRef.current) {
          globeShaderRef.current.uniforms[uniformName].value = easedProgress;
        }

        if (progress < 1) {
          frameRef.current = window.requestAnimationFrame(step);
          return;
        }

        frameRef.current = null;
        onComplete();
      };

      frameRef.current = window.requestAnimationFrame(step);
    };

    let hasRequestedHighDayTexture = false;
    const requestHighDayTexture = () => {
      if (hasRequestedHighDayTexture || isDisposed) return;
      hasRequestedHighDayTexture = true;

      void textureLoader
        .loadAsync(GLOBE_DAY_TEXTURE_HIGH_RES_URL)
        .then((dayTexture) => {
          if (isDisposed) {
            dayTexture.dispose();
            return;
          }

          configureTexture(dayTexture);
          highDayTextureRef.current = dayTexture;

          if (globeShaderRef.current) {
            globeShaderRef.current.uniforms.highDayTexture.value = dayTexture;
            animateShaderMix("dayTextureMix", dayTextureFadeFrameRef, () => {
              globeMaterial.map = dayTexture;
              dayTexture.needsUpdate = true;

              if (globeShaderRef.current) {
                globeShaderRef.current.uniforms.highDayTexture.value =
                  transparentDayTexture;
                globeShaderRef.current.uniforms.dayTextureMix.value = 0;
              }
            });
            return;
          }

          globeMaterial.map = dayTexture;
        })
        .catch(() => {
          // The preview texture is enough to keep the globe usable.
        });
    };

    void textureLoader
      .loadAsync(GLOBE_NIGHT_TEXTURE_PREVIEW_URL)
      .then((nightTexture) => {
        if (isDisposed || isHighNightTextureAppliedRef.current) {
          nightTexture.dispose();
          return;
        }

        configureTexture(nightTexture);
        nightTextureRef.current = nightTexture;

        if (globeShaderRef.current) {
          globeShaderRef.current.uniforms.nightTexture.value = nightTexture;
        }
      })
      .catch(() => {
        // Night lights are decorative and should not block the globe.
      });

    void textureLoader
      .loadAsync(GLOBE_NIGHT_TEXTURE_HIGH_RES_URL)
      .then((nightTexture) => {
        if (isDisposed) {
          nightTexture.dispose();
          return;
        }

        configureTexture(nightTexture);
        highNightTextureRef.current = nightTexture;

        if (globeShaderRef.current) {
          globeShaderRef.current.uniforms.highNightTexture.value = nightTexture;
          animateShaderMix("nightTextureMix", nightTextureFadeFrameRef, () => {
            const previewTexture = nightTextureRef.current;
            isHighNightTextureAppliedRef.current = true;
            nightTextureRef.current = nightTexture;
            highNightTextureRef.current = null;

            if (
              previewTexture &&
              previewTexture !== nightTexture &&
              previewTexture !== blankNightTexture
            ) {
              previewTexture.dispose();
            }

            if (globeShaderRef.current) {
              globeShaderRef.current.uniforms.nightTexture.value = nightTexture;
              globeShaderRef.current.uniforms.highNightTexture.value =
                blankNightTexture;
              globeShaderRef.current.uniforms.nightTextureMix.value = 0;
            }

            requestHighDayTexture();
          });
          return;
        }

        requestHighDayTexture();
      })
      .catch(() => {
        // The preview texture is enough to keep the globe usable.
        requestHighDayTexture();
      });

    return () => {
      isDisposed = true;
      if (dayTextureFadeFrameRef.current !== null) {
        window.cancelAnimationFrame(dayTextureFadeFrameRef.current);
        dayTextureFadeFrameRef.current = null;
      }
      if (nightTextureFadeFrameRef.current !== null) {
        window.cancelAnimationFrame(nightTextureFadeFrameRef.current);
        nightTextureFadeFrameRef.current = null;
      }
      globeShaderRef.current = null;
      directionalLightRef.current = null;

      if (nightTextureRef.current) {
        nightTextureRef.current.dispose();
        nightTextureRef.current = null;
      }
      isHighNightTextureAppliedRef.current = false;
      if (highNightTextureRef.current) {
        highNightTextureRef.current.dispose();
        highNightTextureRef.current = null;
      }
      if (highDayTextureRef.current) {
        highDayTextureRef.current.dispose();
        highDayTextureRef.current = null;
      }
    };
  }, [
    blankNightTexture,
    globeMaterial,
    globeRef,
    isGlobeReady,
    syncSunState,
    transparentDayTexture,
  ]);

  useEffect(() => {
    if (isHomeLanding || !isGlobeReady || !globeRef.current) return;

    const globe = globeRef.current;
    let isDisposed = false;
    const textureLoader = new THREE.TextureLoader();

    void textureLoader
      .loadAsync(SUN_SPRITE_URL)
      .then((sunTexture) => {
        if (isDisposed) {
          sunTexture.dispose();
          return;
        }

        sunTexture.colorSpace = THREE.SRGBColorSpace;
        const glowTexture = createSunGlowTexture();

        const globeRadius = globe.getGlobeRadius();
        const sunGroup = new THREE.Group();
        sunGroup.userData.sunTexture = sunTexture;
        sunGroup.userData.glowTexture = glowTexture;

        const outerGlow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTexture ?? sunTexture,
            color: new THREE.Color("#ffae3d"),
            transparent: true,
            opacity: 0.26,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        outerGlow.scale.set(globeRadius * 2.9, globeRadius * 2.9, 1);
        outerGlow.raycast = () => {};

        const innerGlow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTexture ?? sunTexture,
            color: new THREE.Color("#ffd978"),
            transparent: true,
            opacity: 0.38,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        innerGlow.scale.set(globeRadius * 1.46, globeRadius * 1.46, 1);
        innerGlow.raycast = () => {};

        const core = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: sunTexture,
            color: new THREE.Color("#fff9ee"),
            transparent: true,
            opacity: 0.98,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        core.scale.set(globeRadius * 0.68, globeRadius * 0.68, 1);
        core.raycast = () => {};

        sunGroup.add(outerGlow);
        sunGroup.add(innerGlow);
        sunGroup.add(core);
        globe.scene().add(sunGroup);
        sunGroupRef.current = sunGroup;
        syncSunState(solarTimeRef.current);
      })
      .catch(() => {
        // The sun is decorative and should fail silently if its sprite is unavailable.
      });

    return () => {
      isDisposed = true;
      if (sunGroupRef.current) {
        globe.scene().remove(sunGroupRef.current);
        disposeSunGroup(sunGroupRef.current);
        sunGroupRef.current = null;
      }
    };
  }, [globeRef, isGlobeReady, isHomeLanding, syncSunState]);

  useEffect(() => {
    syncSunState(solarTime);
  }, [solarTime, syncSunState]);

  return (
    <div
      className={`relative w-full ${isLanding ? "h-full bg-transparent" : "h-screen bg-background"} overflow-hidden`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: `url(${GLOBE_BACKGROUND_URL})`,
          backgroundPosition: "center",
          backgroundSize: "cover",
        }}
      />
      <GlobeHoverInfoCard
        visible={showInterface && Boolean(hoverD)}
        kind={hoverLayer}
        countryIso2={hoverCountryIso2}
        title={hoverTitle}
        subtitle={hoverSubtitle}
      />
      <GlobeDateNavigator
        visible={showInterface}
        date={selectedDate}
        isSubdued={isIssuePanelOpen || zoomAltitude < 0.8}
        availableRuns={pipelineRuns}
        onDateChange={setSelectedDate}
      />
      {/*
      <GlobeIssueCategoryFilterPreview
        issues={selectedCountryIssue?.issues ?? []}
        isVisible={
          showInterface && isIssuePanelOpen && panelSelectedSubIssueId === null
        }
        resetKey={selectedCountry?.properties.ISO_A3 ?? null}
        rightPanelWidthCss={rightPanelWidthCss}
      />
      */}
      {canUseMapView && showInterface && (
        <div className="pointer-events-auto absolute left-4 top-4 z-40">
          <ToggleGroup
            type="single"
            value={isMapView ? "map" : "globe"}
            onValueChange={handleDisplayModeChange}
            aria-label="지도 표시 방식"
            className="overflow-hidden rounded-md border border-white/10 bg-black/45 p-0.5 shadow-[0_12px_32px_rgba(2,8,20,0.28)] backdrop-blur-md"
          >
            <Tooltip>
              <TooltipTrigger asChild>
                <ToggleGroupItem
                  value="globe"
                  aria-label="3D 지구본 보기"
                  className="h-8 w-8 flex-none rounded-[5px] border-0 p-0 text-cyan-50/55 shadow-none hover:bg-white/10 hover:text-cyan-50 data-[state=on]:bg-cyan-300/18 data-[state=on]:text-cyan-50"
                >
                  <Globe2 className="h-4 w-4" />
                </ToggleGroupItem>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={8}>
                3D 지구본
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <ToggleGroupItem
                  value="map"
                  aria-label="Google 지도 보기"
                  className="h-8 w-8 flex-none rounded-[5px] border-0 p-0 text-cyan-50/55 shadow-none hover:bg-white/10 hover:text-cyan-50 data-[state=on]:bg-cyan-300/18 data-[state=on]:text-cyan-50"
                >
                  <MapIcon className="h-4 w-4" />
                </ToggleGroupItem>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={8}>
                Google 지도
              </TooltipContent>
            </Tooltip>
          </ToggleGroup>
        </div>
      )}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <div
          ref={globeStageRef}
          className="relative h-full pointer-events-auto"
          style={{
            width: `${globeCanvasWidth}px`,
            willChange: "transform",
            transition: globeStageTransition,
            transform: globeStageTransform,
          }}
        >
          {!isLoaded && (
            <div className="text-foreground text-lg animate-pulse">
              Loading...
            </div>
          )}
          {isLoaded && (
            <div
              className="absolute inset-0"
              style={{
                opacity: isMapView ? 0 : 1,
                pointerEvents: isMapView ? "none" : "auto",
                transition: "opacity 220ms ease",
              }}
            >
              <Globe
                width={globeCanvasWidth}
                height={viewportHeight}
                ref={globeRef}
                globeImageUrl={GLOBE_DAY_TEXTURE_PREVIEW_URL}
                bumpImageUrl={GLOBE_BUMP_TEXTURE_URL}
                globeMaterial={globeMaterial}
                onGlobeReady={() => setIsGlobeReady(true)}
                backgroundImageUrl={GLOBE_BACKGROUND_URL}
                backgroundColor="rgba(0,0,0,0)"
                polygonsData={displayPolygons}
                polygonCapColor={getPolygonCapColor}
                polygonSideColor={getPolygonSideColor}
                polygonStrokeColor={getPolygonStrokeColor}
                polygonAltitude={getPolygonAltitude}
                onPolygonHover={onPolygonHover}
                onPolygonClick={onPolygonClick}
                onGlobeClick={onGlobeBackgroundClick}
                onZoom={onZoom}
                polygonsTransitionDuration={520}
                pathsData={countryOutlinePaths}
                pathPoints={(path) => (path as CountryOutlinePath).points}
                pathColor={getCountryOutlinePathColor}
                pathStroke={getCountryOutlinePathStroke}
                pathPointAlt={(point) => {
                  const pathPoint = point as GlobePathPoint;
                  return typeof pathPoint[2] === "number"
                    ? pathPoint[2]
                    : 0.009;
                }}
                pathResolution={1}
                pathDashLength={1}
                pathDashGap={0}
                pathTransitionDuration={pathTransitionDuration}
                htmlElementsData={displayLabels}
                htmlLat={(d) => (d as LabelData).lat}
                htmlLng={(d) => (d as LabelData).lng}
                htmlAltitude={(d) => (d as LabelData).altitude ?? 0.02}
                htmlElement={renderCountryLabelElement}
                atmosphereColor="#6fa8dc"
                atmosphereAltitude={0.2}
              />
            </div>
          )}
          {isLoaded && isMapView && (
            <div
              className="absolute inset-0 bg-background"
              style={{
                opacity: 1,
                pointerEvents: "auto",
                transition: "opacity 220ms ease",
              }}
            >
              <div ref={mapContainerRef} className="h-full w-full" />
              {mapError && isMapView && (
                <div className="absolute inset-x-4 bottom-4 rounded-md border border-rose-300/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-100 backdrop-blur-md">
                  {mapError}
                </div>
              )}
              <div className="pointer-events-none absolute left-4 top-[4.25rem] rounded-md border border-border bg-card/80 px-3 py-2 backdrop-blur-md">
                <p className="text-xs font-semibold text-foreground">
                  {selectedPlace?.name ?? "현재 지구본 중심"}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {selectedPlace?.address ??
                    `lat ${mapCenter.lat.toFixed(4)} / lng ${mapCenter.lng.toFixed(4)}`}
                </p>
                {mapZoom !== null && (
                  <p className="mt-1 text-[11px] text-foreground/85">
                    zoom {mapZoom.toFixed(1)}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {showInterface ? (
        <RelatedCountryPerspectiveFloatingCard
          sourceCountryCode={selectedCountry?.properties.ISO_A3 ?? null}
          selectedIssue={selectedIssue}
          selectedSubIssueId={panelSelectedSubIssueId}
          relatedCountry={selectedRelatedCountryPerspective}
          anchorLabelId={selectedRelatedCountryPerspectiveAnchorId}
          asOf={selectedDateTimeIso}
          onClose={onRelatedCountryPerspectiveClose}
        />
      ) : null}

      <GlobeIssuePanelSection
        isVisible={showInterface && isIssuePanelOpen}
        selectedCountry={selectedCountry}
        selectedCountryIssue={selectedCountryIssue}
        selectedIssue={selectedIssue}
        panelSelectedIssueId={panelSelectedIssueId}
        panelSelectedSubIssueId={panelSelectedSubIssueId}
        rightPanelWidthCss={rightPanelWidthCss}
        issueSummary={panelIssueSummary}
        backgroundKnowledge={panelBackgroundKnowledge}
        summaryGenerationState={panelSummaryGenerationState}
        personalizedImpact={panelPersonalizedImpact}
        relatedCountries={relatedCountries}
        relatedCountryGenerationState={relatedCountryGenerationState}
        isRelatedCountryLinkViewOpen={isRelatedCountryLinkViewOpen}
        getLocalizedCountryName={getLocalizedCountryName}
        onClose={onCloseRightPanel}
        onIssueSelect={onIssueSelect}
        onIssueDrillDown={onIssueDrillDown}
        onSubIssueSelect={onSubIssueSelect}
        onArticleTitlesRefresh={onArticleTitlesRefresh}
        onRelatedCountryLinkViewToggle={onRelatedCountryLinkViewToggle}
        onRelatedCountryPerspectiveOpen={onRelatedCountryPerspectiveOpen}
        onBackFromDetail={onBackFromDetail}
        onReturnToTop10={onReturnToTop10}
        isDetailMode={isDetailMode}
        isSubIssueZoomLevel={isSubIssueZoomLevel}
        subIssueViewMode={subIssueViewMode}
      />

      <GlobeCountrySidebar
        visible={showInterface}
        countryQuery={countryQuery}
        filteredCountries={filteredCountries}
        placeQuery={placeQuery}
        placeResults={placeResults}
        selectedPlaceId={selectedPlaceId}
        isPlaceSearching={isPlaceSearching}
        placeSearchError={placeSearchError}
        selectedCountryIso={selectedCountryIso}
        hoveredCountryIso={hoveredCountryIso}
        isFocusTransitioning={isFocusTransitioning}
        getLocalizedCountryName={getLocalizedCountryName}
        onQueryChange={onQueryChange}
        onPlaceQueryChange={onPlaceQueryChange}
        onPlaceSearch={onPlaceSearch}
        onPlaceFocus={onPlaceFocus}
        onCountryHover={onCountryHover}
        onCountryLeave={onCountryLeave}
        onCountryFocus={onCountryFocus}
      />

      <GlobeBottomGuide visible={showInterface} />
    </div>
  );
}
