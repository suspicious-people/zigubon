import type {
  CountryFeature,
  CountryIssueData,
  GlobeInteractiveLabelElement,
  LabelData,
  StarData,
} from "@/features/main/components/globe/lib/globe.types";
import { getIssueFreshnessMeta } from "@/features/main/components/globe/lib/issueFreshness";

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
  issues: [],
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

const stripTopRankPrefix = (value: string) =>
  value
    .replace(/^\s*(?:top\s*1|top1|no\.?\s*1|#\s*1|1위)\s*[:：.\-–—|]?\s*/i, "")
    .trim();

const pulsedNewIssueLabelKeys = new Set<string>();

const ensureNewIssuePulseKeyframes = () => {
  if (document.getElementById("globe-new-issue-pulse-style")) return;

  const style = document.createElement("style");
  style.id = "globe-new-issue-pulse-style";
  style.textContent = `
@keyframes globe-new-issue-pulse {
  0% {
    opacity: 0.72;
    transform: translateZ(0) scale(1);
  }
  100% {
    opacity: 0;
    transform: translateZ(0) scale(1.035);
  }
}`;
  document.head.append(style);
};

export const createCountryLabelElement = (label: LabelData) => {
  const el = document.createElement("div") as GlobeInteractiveLabelElement;
  const isCountryTopIssue = label.kind === "countryTopIssue";
  const isIssue = label.kind === "issue";
  const isSubIssue = label.kind === "subIssue";
  const isRelatedCountry = label.kind === "relatedCountry";
  const isInteractive = Boolean(label.onClick);
  const isActive = Boolean(label.isActive);
  const isHovered = Boolean(label.isHovered);
  const freshnessMeta = getIssueFreshnessMeta(label, label.referenceTimeIso);
  const shouldShowNewRing =
    freshnessMeta.isNew && (isIssue || isSubIssue || isCountryTopIssue);
  const newIssuePulseKey =
    label.subIssueId ?? label.issueId ?? `${label.kind ?? "label"}:${label.id}`;
  const shouldPulseNewRing =
    shouldShowNewRing && !pulsedNewIssueLabelKeys.has(newIssuePulseKey);
  const rankWeight = Math.max(0, Math.min(1, label.rankWeight ?? 0.5));
  const maxVisualScale = isSubIssue ? 2.28 : isRelatedCountry ? 1.48 : 1.72;
  const visualScale = Math.min(
    maxVisualScale,
    Math.max(0.86, label.visualScale ?? 1),
  );
  const scalePx = (value: number) => `${(value * visualScale).toFixed(1)}px`;
  const createNewIssueBadge = (compact = false) => {
    const badge = document.createElement("span");
    const badgeText = document.createElement("span");
    badgeText.textContent = freshnessMeta.label ?? "NEW";
    badgeText.style.display = "block";
    badgeText.style.lineHeight = "1";
    badgeText.style.transform = `translateY(${compact ? scalePx(0.35) : scalePx(0.45)})`;
    badge.title = freshnessMeta.title ?? "이번 수집에서 처음 감지된 이슈";
    badge.style.display = "inline-flex";
    badge.style.alignItems = "center";
    badge.style.justifyContent = "center";
    badge.style.minWidth = compact ? scalePx(22) : scalePx(27);
    badge.style.height = compact ? scalePx(10) : scalePx(12);
    badge.style.padding = `0 ${compact ? scalePx(4) : scalePx(5)}`;
    badge.style.borderRadius = scalePx(999);
    badge.style.border = "1px solid rgba(103, 232, 249, 0.92)";
    badge.style.background =
      "linear-gradient(180deg, rgba(8, 31, 37, 0.98) 0%, rgba(6, 22, 31, 0.96) 100%)";
    badge.style.boxShadow =
      "0 0 0 2px rgba(8, 18, 26, 0.92), 0 0 12px rgba(45, 212, 191, 0.32)";
    badge.style.color = "rgba(190, 255, 245, 0.98)";
    badge.style.fontSize = compact ? scalePx(7.1) : scalePx(7.8);
    badge.style.fontWeight = "900";
    badge.style.letterSpacing = "0";
    badge.style.lineHeight = "1";
    badge.style.left = "50%";
    badge.style.pointerEvents = "none";
    badge.style.position = "absolute";
    badge.style.textShadow = "none";
    badge.style.top = compact ? scalePx(-9.6) : scalePx(-10.4);
    badge.style.transform = "translateX(-50%)";
    badge.style.zIndex = "3";
    badge.append(badgeText);

    return badge;
  };

  el.style.whiteSpace = "nowrap";
  el.style.borderRadius = "9999px";
  el.style.position = "relative";
  el.style.willChange = "transform, box-shadow, border-color, background-color";
  el.style.transition =
    "box-shadow 180ms ease, border-color 180ms ease, background-color 180ms ease, color 180ms ease, opacity 180ms ease";

  if (shouldShowNewRing) {
    const newRing = document.createElement("span");
    newRing.setAttribute("aria-hidden", "true");
    newRing.style.position = "absolute";
    newRing.style.inset = isSubIssue ? scalePx(-4.1) : scalePx(-5.2);
    newRing.style.borderRadius = scalePx(isSubIssue ? 999 : 14);
    newRing.style.border = "1.25px solid rgba(84, 255, 218, 0.92)";
    newRing.style.boxShadow =
      "0 0 0 1px rgba(84, 255, 218, 0.08), 0 0 7px rgba(84, 255, 218, 0.12)";
    newRing.style.pointerEvents = "none";
    newRing.style.zIndex = "0";
    el.append(newRing);

    if (shouldPulseNewRing) {
      ensureNewIssuePulseKeyframes();
      pulsedNewIssueLabelKeys.add(newIssuePulseKey);

      const pulseRing = document.createElement("span");
      pulseRing.setAttribute("aria-hidden", "true");
      pulseRing.style.position = "absolute";
      pulseRing.style.inset = isSubIssue ? scalePx(-5.2) : scalePx(-6.4);
      pulseRing.style.borderRadius = scalePx(isSubIssue ? 999 : 16);
      pulseRing.style.border = "1px solid rgba(84, 255, 218, 0.62)";
      pulseRing.style.pointerEvents = "none";
      pulseRing.style.zIndex = "0";
      pulseRing.style.willChange = "opacity, transform";
      pulseRing.style.transform = "translateZ(0)";
      pulseRing.style.animation = "globe-new-issue-pulse 820ms ease-out 1";
      el.append(pulseRing);
    }
  }

  const applyVisualState = (hovered: boolean) => {
    const emphasis = hovered || isHovered;
    const activeOrHovered = isActive || emphasis;

    if (isRelatedCountry) {
      const tone = label.relatedCountryTone ?? "unknown";
      const toneColor =
        tone === "opportunity"
          ? "56, 189, 248"
          : tone === "risk"
            ? "251, 113, 133"
            : tone === "mixed"
              ? "250, 204, 21"
              : "203, 213, 225";
      el.style.background = activeOrHovered
        ? `linear-gradient(180deg, rgba(10, 15, 26, 0.96) 0%, rgba(14, 20, 34, 0.92) 100%)`
        : `linear-gradient(180deg, rgba(10, 15, 26, 0.88) 0%, rgba(14, 20, 34, 0.84) 100%)`;
      el.style.border = `1px solid rgba(${toneColor}, ${activeOrHovered ? 0.76 : 0.52})`;
      el.style.boxShadow = activeOrHovered
        ? `0 ${scalePx(8)} ${scalePx(18)} rgba(0, 0, 0, 0.34), 0 0 ${scalePx(14)} rgba(${toneColor}, 0.26)`
        : `0 ${scalePx(6)} ${scalePx(14)} rgba(0, 0, 0, 0.28), 0 0 ${scalePx(8)} rgba(${toneColor}, 0.14)`;
    } else if (isCountryTopIssue) {
      el.style.background =
        "linear-gradient(90deg, rgba(19, 34, 43, 0.88) 0%, rgba(35, 48, 51, 0.74) 48%, rgba(9, 18, 29, 0.42) 100%)";
      el.style.border = "none";
      el.style.boxShadow =
        "0 12px 26px rgba(0, 0, 0, 0.28), 0 0 12px rgba(92, 220, 255, 0.08)";
    } else if (isSubIssue) {
      const borderAlpha = 0.22 + rankWeight * 0.24;
      const glowAlpha = 0.28;
      el.style.background = `linear-gradient(105deg, rgba(15, 23, 42, 0.24) 0%, rgba(165, 243, 252, ${
        0.34 + rankWeight * 0.12
      }) 52%, rgba(125, 211, 252, ${0.18 + rankWeight * 0.08}) 100%)`;
      el.style.border = `1px solid rgba(244, 255, 242, ${borderAlpha})`;
      el.style.boxShadow = [
        "0 4px 10px rgba(0,0,0,0.16)",
        `0 0 ${scalePx(8)} rgba(244, 255, 242, ${glowAlpha})`,
        `0 0 ${scalePx(14)} rgba(255, 255, 255, ${glowAlpha * 0.32})`,
        "inset 0 0 8px rgba(244, 255, 242, 0.12)",
      ].join(", ");
    } else if (isIssue) {
      const fillAlpha = 0.76 + rankWeight * 0.08;
      el.style.background = `rgba(72, 82, 82, ${fillAlpha + 0.04})`;
      el.style.border = "1px solid transparent";
      el.style.boxShadow = isActive
        ? [
            "0 4px 10px rgba(0,0,0,0.18)",
            `0 0 0 ${scalePx(2)} rgba(226, 244, 255, 0.92)`,
            `0 0 ${scalePx(12)} rgba(147, 197, 253, 0.42)`,
          ].join(", ")
        : "0 4px 10px rgba(0,0,0,0.16)";
    } else {
      const fillAlpha = 0.18 + rankWeight * 0.09;
      const borderAlpha = 0.22 + rankWeight * 0.24;
      el.style.background = `rgba(72, 82, 82, ${fillAlpha + 0.1})`;
      el.style.border = `1px solid rgba(244, 255, 242, ${borderAlpha})`;
      el.style.boxShadow = "0 4px 10px rgba(0,0,0,0.16)";
    }

    const stateTransform = activeOrHovered
      ? "translateY(-2px) scale(1.08)"
      : isActive
        ? "translateY(-1px) scale(1.03)"
        : "translateY(0) scale(1)";

    el.style.transform =
      isCountryTopIssue || isIssue || isRelatedCountry
        ? "translateY(0) scale(1)"
        : stateTransform;
    el.style.opacity = activeOrHovered
      ? "1"
      : (0.82 + rankWeight * 0.16).toFixed(2);
    el.style.zIndex = activeOrHovered ? "12" : "1";
  };

  if (isRelatedCountry) {
    const tone = label.relatedCountryTone ?? "unknown";
    const toneText =
      tone === "opportunity"
        ? "기회"
        : tone === "risk"
          ? "리스크"
          : tone === "mixed"
            ? "혼재"
            : "판단 보류";
    const toneColor =
      tone === "opportunity"
        ? "56, 189, 248"
        : tone === "risk"
          ? "251, 113, 133"
          : tone === "mixed"
            ? "250, 204, 21"
            : "203, 213, 225";

    const anchorStem = document.createElement("span");
    const anchorDot = document.createElement("span");
    const content = document.createElement("div");
    const title = document.createElement("div");
    const toneChip = document.createElement("div");
    const toneChipText = document.createElement("span");
    const flagFrame = document.createElement("div");

    anchorStem.setAttribute("aria-hidden", "true");
    anchorStem.style.position = "absolute";
    anchorStem.style.left = "50%";
    anchorStem.style.bottom = scalePx(-6);
    anchorStem.style.width = scalePx(1);
    anchorStem.style.height = scalePx(7);
    anchorStem.style.background = `rgba(${toneColor}, 0.72)`;
    anchorStem.style.boxShadow = `0 0 ${scalePx(8)} rgba(${toneColor}, 0.34)`;
    anchorStem.style.pointerEvents = "none";
    anchorStem.style.transform = "translateX(-50%)";

    anchorDot.setAttribute("aria-hidden", "true");
    anchorDot.style.position = "absolute";
    anchorDot.style.left = "50%";
    anchorDot.style.bottom = scalePx(-10);
    anchorDot.style.width = scalePx(5);
    anchorDot.style.height = scalePx(5);
    anchorDot.style.borderRadius = "9999px";
    anchorDot.style.background = `rgba(${toneColor}, 0.98)`;
    anchorDot.style.boxShadow = `0 0 0 ${scalePx(3)} rgba(${toneColor}, 0.14), 0 0 ${scalePx(10)} rgba(${toneColor}, 0.42)`;
    anchorDot.style.pointerEvents = "none";
    anchorDot.style.transform = "translateX(-50%)";

    if (label.flagIconUrl) {
      const flag = document.createElement("img");
      flag.alt = `${label.countryName ?? label.issueTitle} flag`;
      flag.src = label.flagIconUrl;
      flag.style.width = "100%";
      flag.style.height = "100%";
      flag.style.objectFit = "cover";
      flagFrame.append(flag);
    } else {
      const fallback = document.createElement("span");
      fallback.textContent = label.iso.slice(0, 2);
      fallback.style.fontSize = scalePx(8);
      fallback.style.fontWeight = "800";
      fallback.style.color = "rgba(248, 252, 255, 0.92)";
      flagFrame.append(fallback);
    }

    flagFrame.style.display = "inline-flex";
    flagFrame.style.alignItems = "center";
    flagFrame.style.justifyContent = "center";
    flagFrame.style.width = scalePx(22);
    flagFrame.style.height = scalePx(14);
    flagFrame.style.alignSelf = "center";
    flagFrame.style.flex = "0 0 auto";
    flagFrame.style.overflow = "hidden";
    flagFrame.style.borderRadius = scalePx(2.5);
    flagFrame.style.border = "1px solid rgba(255, 255, 255, 0.24)";
    flagFrame.style.background = "rgba(2, 6, 23, 0.72)";
    flagFrame.style.boxShadow = "0 1px 3px rgba(0, 0, 0, 0.34)";

    toneChipText.textContent = toneText;
    toneChipText.style.display = "block";
    toneChipText.style.lineHeight = "1";

    toneChip.style.display = "inline-flex";
    toneChip.style.alignItems = "center";
    toneChip.style.justifyContent = "center";
    toneChip.style.boxSizing = "border-box";
    toneChip.style.height = scalePx(14);
    toneChip.style.borderRadius = scalePx(999);
    toneChip.style.background = `rgba(${toneColor}, 0.16)`;
    toneChip.style.border = `1px solid rgba(${toneColor}, 0.42)`;
    toneChip.style.color = `rgba(${toneColor}, 0.98)`;
    toneChip.style.fontSize = scalePx(8);
    toneChip.style.fontWeight = "800";
    toneChip.style.lineHeight = "1";
    toneChip.style.padding = `0 ${scalePx(5)}`;
    toneChip.append(toneChipText);

    title.textContent = label.countryName ?? label.issueTitle;
    title.style.display = "flex";
    title.style.alignItems = "center";
    title.style.height = scalePx(14);
    title.style.maxWidth = scalePx(84);
    title.style.overflow = "hidden";
    title.style.textOverflow = "ellipsis";
    title.style.whiteSpace = "nowrap";
    title.style.fontSize = scalePx(11);
    title.style.fontWeight = "800";
    title.style.color = "rgba(248, 252, 255, 0.96)";
    title.style.lineHeight = "1";
    title.style.letterSpacing = "0";
    title.style.textShadow = "0 1px 3px rgba(0, 0, 0, 0.48)";

    content.style.display = "grid";
    content.style.gridTemplateColumns = `${scalePx(22)} minmax(0, auto) auto`;
    content.style.alignItems = "center";
    content.style.columnGap = scalePx(3);
    content.style.height = scalePx(16);
    content.append(flagFrame, title, toneChip);

    el.append(anchorStem, anchorDot, content);
    el.style.display = "inline-grid";
    el.style.alignItems = "center";
    el.style.justifyItems = "center";
    el.style.boxSizing = "border-box";
    el.style.maxWidth = scalePx(178);
    el.style.minHeight = scalePx(24);
    el.style.overflow = "hidden";
    el.style.padding = `${scalePx(5)} ${scalePx(7)}`;
    el.style.borderRadius = scalePx(7);
    el.style.backdropFilter = "blur(8px)";
    if ("webkitBackdropFilter" in el.style) {
      el.style.webkitBackdropFilter = "blur(8px)";
    }
  } else if (isCountryTopIssue) {
    const countryText = label.countryName ?? label.iso;
    const topIssueText = stripTopRankPrefix(
      label.topIssueTitle ?? label.issueTitle,
    );
    const issueLine = document.createElement("div");
    const countryLine = document.createElement("div");
    const metaLine = document.createElement("div");
    const ruleLine = document.createElement("div");

    issueLine.textContent = topIssueText;
    issueLine.style.maxWidth = scalePx(216);
    issueLine.style.overflow = "hidden";
    issueLine.style.textOverflow = "ellipsis";
    issueLine.style.whiteSpace = "nowrap";
    issueLine.style.fontSize = scalePx(13);
    issueLine.style.fontWeight = "800";
    issueLine.style.color = "rgba(238, 248, 255, 0.98)";
    issueLine.style.letterSpacing = "0";
    issueLine.style.lineHeight = "1.02";
    issueLine.style.marginTop = scalePx(1);

    countryLine.textContent = countryText;
    countryLine.style.display = "inline-block";
    countryLine.style.maxWidth = scalePx(132);
    countryLine.style.overflow = "hidden";
    countryLine.style.textOverflow = "ellipsis";
    countryLine.style.whiteSpace = "nowrap";
    countryLine.style.marginTop = "0";
    countryLine.style.padding = `${scalePx(1)} ${scalePx(6)}`;
    countryLine.style.borderRadius = scalePx(999);
    countryLine.style.background = "transparent";
    countryLine.style.border = "1px solid rgba(146, 226, 255, 0.46)";
    countryLine.style.boxShadow = "none";
    countryLine.style.boxSizing = "border-box";
    countryLine.style.fontSize = scalePx(9.5);
    countryLine.style.fontWeight = "700";
    countryLine.style.color = "rgba(178, 229, 255, 0.98)";
    countryLine.style.letterSpacing = "0";
    countryLine.style.lineHeight = "1.05";

    metaLine.style.display = "flex";
    metaLine.style.alignItems = "center";
    metaLine.style.gap = scalePx(5);
    metaLine.style.minWidth = "0";
    metaLine.style.maxWidth = "100%";
    metaLine.style.whiteSpace = "nowrap";
    metaLine.append(countryLine, issueLine);

    ruleLine.style.height = scalePx(1);
    ruleLine.style.marginTop = scalePx(5);
    ruleLine.style.width = "100%";
    ruleLine.style.background =
      "linear-gradient(90deg, rgba(122, 232, 255, 0.92) 0%, rgba(99, 213, 255, 0.74) 58%, rgba(139, 132, 255, 0.46) 86%, rgba(176, 126, 255, 0) 100%)";
    ruleLine.style.boxShadow = `0 0 ${scalePx(8)} rgba(112, 214, 255, 0.26), ${scalePx(18)} 0 ${scalePx(14)} rgba(158, 121, 255, 0.16)`;

    el.append(metaLine, ruleLine);
    el.style.display = "inline-block";
    el.style.width = "max-content";
    el.style.minWidth = scalePx(104);
    el.style.maxWidth = scalePx(248);
    el.style.padding = `${scalePx(4)} ${scalePx(8)} ${scalePx(3)}`;
    el.style.borderRadius = scalePx(3);
    el.style.whiteSpace = "nowrap";
  } else if (isSubIssue) {
    const marker = document.createElement("span");
    const title = document.createElement("span");

    marker.style.width = scalePx(3);
    marker.style.height = scalePx(3);
    marker.style.flex = "0 0 auto";
    marker.style.borderRadius = "9999px";
    marker.style.background = "rgba(165, 243, 252, 0.8)";
    marker.style.boxShadow = `0 0 ${scalePx(5)} rgba(125, 211, 252, 0.55)`;

    title.textContent = label.issueTitle;
    title.style.display = "inline-block";
    title.style.minWidth = "0";
    title.style.width = "auto";
    title.style.maxWidth = scalePx(220);
    title.style.overflow = "hidden";
    title.style.textOverflow = "ellipsis";
    title.style.whiteSpace = "nowrap";
    title.style.lineHeight = "1";
    title.style.verticalAlign = "middle";

    el.append(marker, title);
    el.style.display = "inline-flex";
    el.style.alignItems = "center";
    el.style.gap = scalePx(6);
    el.style.maxWidth = scalePx(252);
    el.style.overflow = "hidden";
    el.style.fontSize = scalePx(9.8);
    el.style.fontWeight = "750";
    el.style.letterSpacing = "0";
    el.style.padding = `${scalePx(1)} ${scalePx(9)} ${scalePx(1)} ${scalePx(8)}`;
  } else if (isIssue) {
    const labelRing = document.createElement("span");
    const rank = document.createElement("span");
    const rankRing = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "svg",
    );
    const rankRingDefs = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "defs",
    );
    const rankRingGradient = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "linearGradient",
    );
    const rankRingCircle = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "circle",
    );
    const rankText = document.createElement("span");
    const content = document.createElement("span");
    const title = document.createElement("span");

    rankText.textContent =
      typeof label.displayRank === "number" ? String(label.displayRank) : "";
    rankText.style.display = "block";
    rankText.style.lineHeight = "1";
    rankText.style.position = "relative";
    rankText.style.transform = "translateY(-0.04em)";
    rankText.style.zIndex = "1";

    rank.style.display = label.displayRank ? "inline-flex" : "none";
    rank.style.alignItems = "center";
    rank.style.justifyContent = "center";
    rank.style.width = scalePx(15);
    rank.style.height = scalePx(15);
    rank.style.flex = "0 0 auto";
    rank.style.borderRadius = "9999px";
    rank.style.background = "transparent";
    rank.style.boxShadow = "none";
    rank.style.fontSize = scalePx(8);
    rank.style.fontWeight = "800";
    rank.style.lineHeight = "1";
    rank.style.color = "rgba(248, 252, 245, 0.97)";
    rank.style.position = "relative";
    rank.style.zIndex = "1";

    rankRing.style.position = "absolute";
    rankRing.style.inset = "0";
    rankRing.style.display = "block";
    rankRing.style.height = "100%";
    rankRing.style.pointerEvents = "none";
    rankRing.style.width = "100%";
    rankRing.setAttribute("aria-hidden", "true");
    rankRing.setAttribute("focusable", "false");
    rankRing.setAttribute("viewBox", "0 0 24 24");
    rankRing.setAttribute("preserveAspectRatio", "none");

    const rankGradientId = `globe-rank-ring-${label.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
    rankRingGradient.setAttribute("id", rankGradientId);
    rankRingGradient.setAttribute("x1", "0%");
    rankRingGradient.setAttribute("x2", "100%");
    rankRingGradient.setAttribute("y1", "50%");
    rankRingGradient.setAttribute("y2", "50%");
    const rankRingAlpha = 0.18 + rankWeight * 0.2;
    [
      ["0%", "rgb(122, 232, 255)", String(rankRingAlpha + 0.04)],
      ["58%", "rgb(99, 213, 255)", String(rankRingAlpha)],
      ["86%", "rgb(139, 132, 255)", String(rankRingAlpha * 0.78)],
      ["100%", "rgb(176, 126, 255)", String(rankRingAlpha * 0.52)],
    ].forEach(([offset, color, opacity]) => {
      const stop = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "stop",
      );
      stop.setAttribute("offset", offset);
      stop.setAttribute("stop-color", color);
      stop.setAttribute("stop-opacity", opacity);
      rankRingGradient.append(stop);
    });
    rankRingCircle.setAttribute("cx", "12");
    rankRingCircle.setAttribute("cy", "12");
    rankRingCircle.setAttribute("r", "11.5");
    rankRingCircle.setAttribute("fill", "none");
    rankRingCircle.setAttribute("stroke", `url(#${rankGradientId})`);
    rankRingCircle.setAttribute("stroke-width", "1.2");
    rankRingCircle.setAttribute("vector-effect", "non-scaling-stroke");
    rankRingDefs.append(rankRingGradient);
    rankRing.append(rankRingDefs, rankRingCircle);

    title.textContent = label.issueTitle;
    title.style.display = "block";
    title.style.minWidth = "0";
    title.style.maxWidth = scalePx(166);
    title.style.overflow = "hidden";
    title.style.textOverflow = "ellipsis";
    title.style.whiteSpace = "nowrap";
    title.style.lineHeight = "1";
    title.style.position = "relative";
    title.style.zIndex = "1";

    content.style.display = "grid";
    content.style.gridTemplateColumns = label.displayRank
      ? `${scalePx(15)} minmax(0, 1fr)`
      : "minmax(0, 1fr)";
    content.style.alignItems = "center";
    content.style.columnGap = scalePx(4);
    content.style.minWidth = "0";
    content.style.maxWidth = "100%";
    content.style.whiteSpace = "nowrap";
    content.style.position = "relative";
    content.style.zIndex = "1";

    const issueBorderAlpha = 0.32 + rankWeight * 0.28;
    labelRing.style.position = "absolute";
    labelRing.style.inset = "0";
    labelRing.style.borderRadius = "inherit";
    labelRing.style.padding = "1.55px";
    labelRing.style.boxSizing = "border-box";
    labelRing.style.pointerEvents = "none";
    labelRing.style.zIndex = "0";
    labelRing.style.background = isActive
      ? "linear-gradient(90deg, rgba(248, 252, 255, 0.98) 0%, rgba(191, 219, 254, 0.96) 48%, rgba(147, 197, 253, 0.92) 100%)"
      : `linear-gradient(90deg, rgba(244, 255, 242, ${issueBorderAlpha}) 0%, rgba(244, 255, 242, ${issueBorderAlpha}) 56%, rgba(122, 232, 255, 0.22) 72%, rgba(99, 213, 255, 0.19) 86%, rgba(139, 132, 255, 0.14) 100%)`;
    labelRing.style.mask =
      "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)";
    (
      labelRing.style as CSSStyleDeclaration & {
        WebkitMask?: string;
        WebkitMaskComposite?: string;
        maskComposite?: string;
      }
    ).WebkitMask =
      "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)";
    (
      labelRing.style as CSSStyleDeclaration & {
        WebkitMaskComposite?: string;
        maskComposite?: string;
      }
    ).WebkitMaskComposite = "xor";
    (
      labelRing.style as CSSStyleDeclaration & { maskComposite?: string }
    ).maskComposite = "exclude";

    rank.append(rankRing, rankText);
    if (label.displayRank) {
      content.append(rank, title);
    } else {
      content.append(title);
    }
    el.append(labelRing, content);
    el.style.display = "inline-grid";
    el.style.alignItems = "center";
    el.style.gridTemplateColumns = "minmax(0, 1fr)";
    el.style.width = "max-content";
    el.style.maxWidth = scalePx(206);
    el.style.overflow = "hidden";
    el.style.fontSize = scalePx(11.5);
    el.style.fontWeight = "800";
    el.style.letterSpacing = "0";
    el.style.lineHeight = "1";
    el.style.whiteSpace = "nowrap";
    el.style.padding = `${scalePx(5.7)} ${scalePx(12.8)} ${scalePx(5.7)} ${scalePx(8.3)}`;
    el.style.borderRadius = scalePx(10);
  } else {
    el.textContent = label.issueTitle;
    el.style.maxWidth = scalePx(166);
    el.style.overflow = "hidden";
    el.style.textOverflow = "ellipsis";
    el.style.fontSize = scalePx(11.5);
    el.style.fontWeight = "800";
    el.style.letterSpacing = "0";
    el.style.padding = `${scalePx(5)} ${scalePx(13)}`;
  }

  if (shouldShowNewRing) {
    el.append(createNewIssueBadge(isCountryTopIssue || isSubIssue));
    el.style.overflow = "visible";
  }

  el.style.color = isCountryTopIssue
    ? "rgba(224, 247, 255, 0.95)"
    : isSubIssue
      ? "rgb(255, 255, 255)"
      : "rgba(248, 252, 245, 0.97)";
  el.style.pointerEvents = isInteractive ? "auto" : "none";
  el.style.cursor = isInteractive ? "pointer" : "default";
  el.style.textShadow = isCountryTopIssue
    ? "0 2px 6px rgba(0, 0, 0, 0.85)"
    : "none";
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
    if (isCountryTopIssue || isIssue || isSubIssue) return;
    applyVisualState(hovered);
  };
  el.__emitGlobeHoverStart = () => {
    label.onHoverStart?.();
  };
  el.__emitGlobeHoverEnd = () => {
    label.onHoverEnd?.();
  };
  el.__emitGlobeClick = () => {
    label.onClick?.();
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
