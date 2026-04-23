import {
  DEFAULT_ISSUE_TITLES,
  createIssueList,
} from "@/features/main/components/globe.constants";
import type {
  CountryFeature,
  CountryIssueData,
  LabelData,
  StarData,
} from "@/features/main/components/globe.types";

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
  const el = document.createElement("div");
  const isCountryTopIssue = label.kind === "countryTopIssue";
  if (isCountryTopIssue) {
    const countryText = label.countryName ?? label.iso;
    const topIssueText = label.topIssueTitle ?? label.issueTitle;
    const issueLine = document.createElement("div");
    const countryLine = document.createElement("div");

    issueLine.textContent = topIssueText;
    issueLine.style.fontSize = "11px";
    issueLine.style.fontWeight = "700";
    issueLine.style.color = "rgba(228, 245, 255, 0.97)";
    issueLine.style.lineHeight = "1.15";

    countryLine.textContent = countryText;
    countryLine.style.marginTop = "2px";
    countryLine.style.fontSize = "9px";
    countryLine.style.fontWeight = "600";
    countryLine.style.color = "rgba(171, 207, 238, 0.88)";
    countryLine.style.lineHeight = "1.1";

    el.append(issueLine, countryLine);
    el.style.background = "rgba(7, 23, 43, 0.6)";
    el.style.border = "1px solid rgba(126, 184, 232, 0.38)";
    el.style.padding = "4px 7px";
    el.style.whiteSpace = "nowrap";
  } else {
    el.textContent = label.issueTitle;
    el.style.fontSize = label.kind === "subIssue" ? "10px" : "11px";
    el.style.fontWeight = "700";
    el.style.whiteSpace = "nowrap";
    el.style.padding = "2px 9px";
  }
  el.style.color = "rgba(224, 247, 255, 0.95)";
  el.style.pointerEvents = label.onClick ? "auto" : "none";
  el.style.cursor = label.onClick ? "pointer" : "default";
  el.style.textShadow = "0 2px 6px rgba(0, 0, 0, 0.85)";
  el.style.zIndex = "1";
  if (!isCountryTopIssue && label.kind === "subIssue") {
    el.style.background = label.isActive
      ? "rgba(34, 211, 238, 0.34)"
      : "rgba(12, 32, 58, 0.72)";
    el.style.border = label.isActive
      ? "1px solid rgba(34, 211, 238, 0.85)"
      : "1px solid rgba(137, 193, 255, 0.35)";
  } else if (!isCountryTopIssue) {
    el.style.background = label.isActive
      ? "rgba(137, 193, 255, 0.28)"
      : "rgba(12, 32, 58, 0.72)";
    el.style.border = label.isActive
      ? "1px solid rgba(190, 230, 255, 0.9)"
      : "1px solid rgba(137, 193, 255, 0.35)";
  }
  el.style.borderRadius = "9999px";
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
