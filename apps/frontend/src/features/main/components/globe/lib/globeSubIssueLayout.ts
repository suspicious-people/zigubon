import type { SubIssueData } from "@/features/main/components/globe/lib/globe.types";

export const getRankedSubIssues = (subIssues: SubIssueData[]) =>
  subIssues
    .map((subIssue, index) => ({ subIssue, index }))
    .sort((a, b) => {
      if (
        typeof a.subIssue.relevanceRank === "number" ||
        typeof b.subIssue.relevanceRank === "number"
      ) {
        return (
          (a.subIssue.relevanceRank ?? Number.POSITIVE_INFINITY) -
            (b.subIssue.relevanceRank ?? Number.POSITIVE_INFINITY) ||
          a.index - b.index
        );
      }

      if (
        typeof a.subIssue.relevanceScore === "number" ||
        typeof b.subIssue.relevanceScore === "number"
      ) {
        return (
          (b.subIssue.relevanceScore ?? Number.NEGATIVE_INFINITY) -
            (a.subIssue.relevanceScore ?? Number.NEGATIVE_INFINITY) ||
          a.index - b.index
        );
      }

      return a.index - b.index;
    })
    .map(({ subIssue }) => subIssue);

export const clampGlobeLat = (lat: number) => Math.max(-82, Math.min(82, lat));

export const normalizeGlobeLng = (lng: number) => {
  if (lng > 180) return lng - 360;
  if (lng < -180) return lng + 360;
  return lng;
};

export const getSubIssueOrbitOffset = (index: number) => {
  const offsets = [
    { forward: 1.35, side: -1.05 },
    { forward: 1.65, side: 1.18 },
    { forward: 2.7, side: -2.25 },
    { forward: 2.58, side: 0.08 },
    { forward: 2.86, side: 1.78 },
    { forward: 3.42, side: -0.98 },
    { forward: 4.35, side: 0.75 },
    { forward: 4.95, side: 1.55 },
    { forward: 4.45, side: -0.02 },
    { forward: 3.7, side: 3.0 },
  ];
  const fallbackForward = 1.35 + Math.floor(index / 2) * 0.72;
  const fallbackSide = index % 2 === 0 ? -1.42 : 1.42;

  return offsets[index] ?? { forward: fallbackForward, side: fallbackSide };
};

export const getSubIssueClusterFocusPoint = ({
  anchorLat,
  anchorLng,
  countryCenter,
  issueOrder,
  totalIssueCount,
  subIssueCount,
}: {
  anchorLat: number;
  anchorLng: number;
  countryCenter: { lat: number; lng: number };
  issueOrder: number;
  totalIssueCount: number;
  subIssueCount: number;
}) => {
  const fallbackAngleBase = (Math.PI * 2 * issueOrder) / totalIssueCount;
  const outwardAngle =
    anchorLat === countryCenter.lat && anchorLng === countryCenter.lng
      ? fallbackAngleBase
      : Math.atan2(
          anchorLat - countryCenter.lat,
          anchorLng - countryCenter.lng,
        );
  const outwardLat = Math.sin(outwardAngle);
  const outwardLng = Math.cos(outwardAngle);
  const sideLat = Math.sin(outwardAngle + Math.PI / 2);
  const sideLng = Math.cos(outwardAngle + Math.PI / 2);
  const anchorWeight = 1.7;
  let latSum = anchorLat * anchorWeight;
  let lngSum = anchorLng * anchorWeight;
  let weightSum = anchorWeight;

  for (let index = 0; index < subIssueCount; index += 1) {
    const { forward, side } = getSubIssueOrbitOffset(index);
    latSum += clampGlobeLat(anchorLat + outwardLat * forward + sideLat * side);
    lngSum += normalizeGlobeLng(
      anchorLng + outwardLng * forward + sideLng * side,
    );
    weightSum += 1;
  }

  return {
    lat: clampGlobeLat(latSum / weightSum),
    lng: normalizeGlobeLng(lngSum / weightSum),
  };
};
