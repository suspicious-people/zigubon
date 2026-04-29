import {
  DEFAULT_ISSUE_TITLES,
  createIssueList,
} from "@/features/main/components/globe/lib/globe.constants";
import type {
  CountryFeature,
  CountryIssueData,
  GlobeInteractiveLabelElement,
  LabelData,
  StarData,
} from "@/features/main/components/globe/lib/globe.types";

export const createSeededStars = (count: number, seed: number): StarData[] => {
  let state = seed;
  const next = () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };

  return Array.from({ length: count }, () => {
    const sizeVal = next();
    const size = sizeVal > 0.95 ? 3 : sizeVal > 0.7 ? 2 : 1;
    return {
      left: `${(next() * 100).toFixed(4)}%`,
      top: `${(next() * 100).toFixed(4)}%`,
      opacity: 0.5 + next() * 0.5,
      size,
    };
  });
};

export const STAR_FIELD = createSeededStars(150, 20260416);

const getRingArea = (ring: number[][]): number => {
  if (ring.length < 3) return 0;
  let area = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const current = ring[i];
    const next = ring[(i + 1) % ring.length];
    area += current[0] * next[1] - next[0] * current[1];
  }
  return Math.abs(area * 0.5);
};

export const getCountryAreaScore = (feature: CountryFeature): number => {
  const coords = feature.geometry.coordinates;
  if (feature.geometry.type === "Polygon") {
    const polygon = coords as number[][][];
    return polygon[0] ? getRingArea(polygon[0]) : 0;
  }
  if (feature.geometry.type === "MultiPolygon") {
    const multiPolygon = coords as number[][][][];
    return multiPolygon.reduce(
      (sum, polygon) => sum + (polygon[0] ? getRingArea(polygon[0]) : 0),
      0,
    );
  }
  return 0;
};

export const buildFallbackCountryIssue = (
  countryName: string,
  iso: string,
): CountryIssueData => ({
  countryOverview: `${countryName}(${iso}) 관련 기본 브리핑 정보입니다.`,
  issues: createIssueList(iso, DEFAULT_ISSUE_TITLES),
});

export const getPolygonCenter = (
  feature: CountryFeature,
): { lat: number; lng: number } => {
  const coords = feature.geometry.coordinates;
  let allPoints: number[][] = [];

  if (feature.geometry.type === "Polygon") {
    allPoints = (coords as number[][][])[0];
  } else if (feature.geometry.type === "MultiPolygon") {
    let maxLen = 0;
    let biggestRing: number[][] = [];
    for (const polygon of coords as number[][][][]) {
      if (polygon[0] && polygon[0].length > maxLen) {
        maxLen = polygon[0].length;
        biggestRing = polygon[0];
      }
    }
    allPoints = biggestRing;
  }

  if (allPoints.length === 0) return { lat: 0, lng: 0 };

  let sumLng = 0;
  let sumLat = 0;
  for (const point of allPoints) {
    sumLng += point[0];
    sumLat += point[1];
  }
  return {
    lng: sumLng / allPoints.length,
    lat: sumLat / allPoints.length,
  };
};

export const createCountryLabelElement = (label: LabelData) => {
  const el = document.createElement("div") as GlobeInteractiveLabelElement;
  const isCountryTopIssue = label.kind === "countryTopIssue";
  const isSubIssue = label.kind === "subIssue";
  const isInteractive = Boolean(label.onClick);
  const isActive = Boolean(label.isActive);
  const isHovered = Boolean(label.isHovered);
  const rankWeight = Math.max(0, Math.min(1, label.rankWeight ?? 0.5));
  const maxVisualScale = isSubIssue ? 2.55 : 1.72;
  const visualScale = Math.min(
    maxVisualScale,
    Math.max(0.86, label.visualScale ?? 1),
  );
  const scalePx = (value: number) => `${(value * visualScale).toFixed(1)}px`;

  el.style.whiteSpace = "nowrap";
  el.style.borderRadius = "9999px";
  el.style.willChange = "transform, box-shadow, border-color, background-color";
  el.style.transition =
    "transform 180ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease, border-color 180ms ease, background-color 180ms ease, color 180ms ease, opacity 180ms ease";
  el.style.backdropFilter = "blur(7px)";
  (
    el.style as CSSStyleDeclaration & { WebkitBackdropFilter?: string }
  ).WebkitBackdropFilter = "blur(7px)";

  const applyVisualState = (hovered: boolean) => {
    const emphasis = hovered || isHovered;
    const activeOrHovered = isActive || emphasis;

    if (isCountryTopIssue) {
      el.style.background = activeOrHovered
        ? "linear-gradient(180deg, rgba(27,64,98,0.85) 0%, rgba(12,30,53,0.9) 100%)"
        : "rgba(7, 23, 43, 0.62)";
      el.style.border = activeOrHovered
        ? "1px solid rgba(147, 220, 255, 0.95)"
        : "1px solid rgba(126, 184, 232, 0.4)";
      el.style.boxShadow = activeOrHovered
        ? "0 10px 26px rgba(14, 68, 118, 0.58), 0 0 18px rgba(126, 207, 255, 0.42)"
        : "0 3px 10px rgba(0,0,0,0.34)";
    } else if (isSubIssue) {
      const fillAlpha = activeOrHovered ? 0.92 : 0.56 + rankWeight * 0.18;
      const borderAlpha = activeOrHovered ? 0.98 : 0.34 + rankWeight * 0.36;
      el.style.background = activeOrHovered
        ? "linear-gradient(180deg, rgba(24,78,98,0.9) 0%, rgba(9,36,58,0.92) 100%)"
        : `linear-gradient(180deg, rgba(10, 58, 76, ${fillAlpha}) 0%, rgba(8, 28, 48, ${fillAlpha + 0.08}) 100%)`;
      el.style.border = activeOrHovered
        ? "1px solid rgba(67, 231, 255, 0.95)"
        : `1px solid rgba(105, 220, 245, ${borderAlpha})`;
      el.style.boxShadow = activeOrHovered
        ? "0 10px 24px rgba(3, 75, 99, 0.52), 0 0 16px rgba(52, 211, 235, 0.52)"
        : `0 4px 12px rgba(0,0,0,0.34), 0 0 ${scalePx(7 + rankWeight * 5)} rgba(52, 211, 235, ${0.12 + rankWeight * 0.16})`;
    } else {
      const fillAlpha = activeOrHovered ? 0.94 : 0.58 + rankWeight * 0.26;
      const borderAlpha = activeOrHovered ? 0.98 : 0.38 + rankWeight * 0.42;
      el.style.background = activeOrHovered
        ? "linear-gradient(180deg, rgba(115,91,42,0.92) 0%, rgba(45,38,31,0.95) 100%)"
        : `linear-gradient(180deg, rgba(74, 58, 31, ${fillAlpha}) 0%, rgba(20, 32, 48, ${fillAlpha + 0.04}) 100%)`;
      el.style.border = activeOrHovered
        ? "1px solid rgba(255, 232, 169, 0.98)"
        : `1px solid rgba(255, 208, 112, ${borderAlpha})`;
      el.style.boxShadow = activeOrHovered
        ? "0 10px 24px rgba(81, 61, 25, 0.58), 0 0 17px rgba(255, 210, 115, 0.5)"
        : `0 4px 12px rgba(0,0,0,0.34), 0 0 ${scalePx(6 + rankWeight * 7)} rgba(255, 199, 92, ${0.12 + rankWeight * 0.18})`;
    }

    el.style.transform = activeOrHovered
      ? "translateY(-2px) scale(1.08)"
      : isActive
        ? "translateY(-1px) scale(1.03)"
        : "translateY(0) scale(1)";
    el.style.opacity = activeOrHovered
      ? "1"
      : (0.82 + rankWeight * 0.16).toFixed(2);
    el.style.zIndex = activeOrHovered ? "12" : "1";
  };

  if (isCountryTopIssue) {
    const countryText = label.countryName ?? label.iso;
    const topIssueText = label.topIssueTitle ?? label.issueTitle;
    const issueLine = document.createElement("div");
    const countryLine = document.createElement("div");

    issueLine.textContent = topIssueText;
    issueLine.style.maxWidth = scalePx(156);
    issueLine.style.overflow = "hidden";
    issueLine.style.textOverflow = "ellipsis";
    issueLine.style.fontSize = scalePx(11);
    issueLine.style.fontWeight = "700";
    issueLine.style.color = "rgba(228, 245, 255, 0.97)";
    issueLine.style.letterSpacing = "0";
    issueLine.style.lineHeight = "1.15";

    countryLine.textContent = countryText;
    countryLine.style.maxWidth = scalePx(156);
    countryLine.style.overflow = "hidden";
    countryLine.style.textOverflow = "ellipsis";
    countryLine.style.marginTop = scalePx(2);
    countryLine.style.fontSize = scalePx(9);
    countryLine.style.fontWeight = "600";
    countryLine.style.color = "rgba(171, 207, 238, 0.88)";
    countryLine.style.letterSpacing = "0";
    countryLine.style.lineHeight = "1.1";

    el.append(issueLine, countryLine);
    el.style.padding = `${scalePx(4)} ${scalePx(7)}`;
  } else {
    el.textContent = label.issueTitle;
    el.style.maxWidth = scalePx(isSubIssue ? 118 : 144);
    el.style.overflow = "hidden";
    el.style.textOverflow = "ellipsis";
    el.style.fontSize = scalePx(isSubIssue ? 10 : 11);
    el.style.fontWeight = "700";
    el.style.letterSpacing = "0";
    el.style.padding = isSubIssue
      ? `${scalePx(3)} ${scalePx(9)}`
      : `${scalePx(3)} ${scalePx(10)}`;
  }
  el.style.color = isSubIssue
    ? "rgba(220, 252, 255, 0.96)"
    : isCountryTopIssue
      ? "rgba(224, 247, 255, 0.95)"
      : "rgba(255, 240, 200, 0.97)";
  el.style.pointerEvents = isInteractive ? "auto" : "none";
  el.style.cursor = isInteractive ? "pointer" : "default";
  el.style.textShadow = "0 2px 6px rgba(0, 0, 0, 0.85)";
  el.dataset.globeInteractiveLabel = isInteractive ? "1" : "0";
  el.dataset.globeLabelId = label.id;
  if (label.kind) {
    el.dataset.globeLabelKind = label.kind;
  }
  if (label.issueId) {
    el.dataset.globeIssueId = label.issueId;
  }
  el.__globeLabelId = label.id;
  el.__setGlobeHovered = (hovered: boolean) => {
    applyVisualState(hovered);
  };
  el.__emitGlobeHoverStart = () => {
    label.onHoverStart?.();
  };
  el.__emitGlobeHoverEnd = () => {
    label.onHoverEnd?.();
  };
  applyVisualState(false);

  if (label.onClick) {
    const stopEvent = (event: Event) => {
      event.stopPropagation();
      if ("preventDefault" in event) {
        event.preventDefault();
      }
    };
    el.onpointerdown = stopEvent;
    el.onpointerup = stopEvent;
    el.onmousedown = stopEvent;
    el.onmouseup = stopEvent;
    el.ontouchstart = stopEvent;
    el.ontouchend = stopEvent;
    el.onclick = (event) => {
      stopEvent(event);
      label.onClick?.();
    };
  }
  return el;
};
