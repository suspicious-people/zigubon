import { DEFAULT_ISSUE_TITLES, createIssueList } from "@/features/main/components/globe.constants"
import type { CountryFeature, CountryIssueData, LabelData, StarData } from "@/features/main/components/globe.types"

export const createSeededStars = (count: number, seed: number): StarData[] => {
  let state = seed
  const next = () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }

  return Array.from({ length: count }, () => {
    const sizeVal = next()
    const size = sizeVal > 0.95 ? 3 : sizeVal > 0.7 ? 2 : 1
    return {
      left: `${(next() * 100).toFixed(4)}%`,
      top: `${(next() * 100).toFixed(4)}%`,
      opacity: 0.5 + next() * 0.5,
      size,
    }
  })
}

export const STAR_FIELD = createSeededStars(150, 20260416)

const getRingArea = (ring: number[][]): number => {
  if (ring.length < 3) return 0
  let area = 0
  for (let i = 0; i < ring.length; i += 1) {
    const current = ring[i]
    const next = ring[(i + 1) % ring.length]
    area += current[0] * next[1] - next[0] * current[1]
  }
  return Math.abs(area * 0.5)
}

export const getCountryAreaScore = (feature: CountryFeature): number => {
  const coords = feature.geometry.coordinates
  if (feature.geometry.type === "Polygon") {
    const polygon = coords as number[][][]
    return polygon[0] ? getRingArea(polygon[0]) : 0
  }
  if (feature.geometry.type === "MultiPolygon") {
    const multiPolygon = coords as number[][][][]
    return multiPolygon.reduce((sum, polygon) => sum + (polygon[0] ? getRingArea(polygon[0]) : 0), 0)
  }
  return 0
}

export const buildFallbackCountryIssue = (countryName: string, iso: string): CountryIssueData => ({
  countryOverview: `${countryName}(${iso}) 관련 기본 브리핑 정보입니다.`,
  issues: createIssueList(iso, DEFAULT_ISSUE_TITLES),
})

export const getPolygonCenter = (feature: CountryFeature): { lat: number; lng: number } => {
  const coords = feature.geometry.coordinates
  let allPoints: number[][] = []

  if (feature.geometry.type === "Polygon") {
    allPoints = (coords as number[][][])[0]
  } else if (feature.geometry.type === "MultiPolygon") {
    let maxLen = 0
    let biggestRing: number[][] = []
    for (const polygon of coords as number[][][][]) {
      if (polygon[0] && polygon[0].length > maxLen) {
        maxLen = polygon[0].length
        biggestRing = polygon[0]
      }
    }
    allPoints = biggestRing
  }

  if (allPoints.length === 0) return { lat: 0, lng: 0 }

  let sumLng = 0
  let sumLat = 0
  for (const point of allPoints) {
    sumLng += point[0]
    sumLat += point[1]
  }
  return {
    lng: sumLng / allPoints.length,
    lat: sumLat / allPoints.length,
  }
}

export const createCountryLabelElement = (label: LabelData) => {
  const el = document.createElement("div")
  const title =
    label.kind === "issue" && label.priority
      ? `${label.priority}순위 · ${label.issueTitle}`
      : label.issueTitle
  el.textContent = title
  el.style.color = "rgba(224, 247, 255, 0.95)"
  el.style.fontSize = label.kind === "subIssue" ? "10px" : "11px"
  el.style.fontWeight = "700"
  el.style.whiteSpace = "nowrap"
  el.style.pointerEvents = label.onClick ? "auto" : "none"
  el.style.cursor = label.onClick ? "pointer" : "default"
  el.style.textShadow = "0 2px 6px rgba(0, 0, 0, 0.85)"
  el.style.zIndex = "1"
  if (label.kind === "subIssue") {
    el.style.background = label.isActive ? "rgba(34, 211, 238, 0.34)" : "rgba(12, 32, 58, 0.72)"
    el.style.border = label.isActive ? "1px solid rgba(34, 211, 238, 0.85)" : "1px solid rgba(137, 193, 255, 0.35)"
  } else {
    if (label.priorityTier === "high") {
      el.style.background = label.isActive ? "rgba(255, 214, 102, 0.34)" : "rgba(90, 67, 18, 0.78)"
      el.style.border = label.isActive ? "1px solid rgba(255, 231, 160, 0.95)" : "1px solid rgba(255, 214, 102, 0.6)"
      el.style.color = "rgba(255, 248, 221, 0.98)"
    } else if (label.priorityTier === "medium") {
      el.style.background = label.isActive ? "rgba(137, 193, 255, 0.28)" : "rgba(12, 32, 58, 0.72)"
      el.style.border = label.isActive ? "1px solid rgba(190, 230, 255, 0.9)" : "1px solid rgba(137, 193, 255, 0.35)"
    } else {
      el.style.background = label.isActive ? "rgba(117, 146, 176, 0.22)" : "rgba(11, 26, 46, 0.65)"
      el.style.border = label.isActive ? "1px solid rgba(171, 199, 227, 0.75)" : "1px solid rgba(122, 154, 184, 0.35)"
      el.style.color = "rgba(208, 226, 243, 0.92)"
    }
  }
  el.style.borderRadius = "9999px"
  el.style.padding = "2px 9px"
  if (label.onClick) {
    el.onclick = (event) => {
      event.stopPropagation()
      label.onClick?.()
    }
  }
  return el
}
