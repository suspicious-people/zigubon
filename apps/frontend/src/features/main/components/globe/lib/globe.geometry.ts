import type { CountryFeature } from "@/features/main/components/globe/lib/globe.types";

export const getPrimaryRing = (feature: CountryFeature): number[][] => {
  const coords = feature.geometry.coordinates;
  if (feature.geometry.type === "Polygon") {
    return (coords as number[][][])[0] ?? [];
  }
  if (feature.geometry.type === "MultiPolygon") {
    const polygons = coords as number[][][][];
    let maxLen = 0;
    let biggestRing: number[][] = [];
    for (const polygon of polygons) {
      if (polygon[0] && polygon[0].length > maxLen) {
        maxLen = polygon[0].length;
        biggestRing = polygon[0];
      }
    }
    return biggestRing;
  }
  return [];
};

export const normalizeRingPoints = (ring: number[][]) => {
  if (ring.length <= 1) return ring;
  const first = ring[0];
  const last = ring[ring.length - 1];
  const isClosed = first[0] === last[0] && first[1] === last[1];
  return isClosed ? ring.slice(0, -1) : ring;
};

export const splitRingIntoArcs = (ring: number[][], sliceCount: number) => {
  let points = normalizeRingPoints(ring);
  if (points.length < 3 || sliceCount <= 0) return [];

  if (points.length < sliceCount * 2) {
    const targetCount = Math.max(sliceCount * 6, points.length * 2);
    const expanded: number[][] = [];
    const n = points.length;
    for (let i = 0; i < targetCount; i += 1) {
      const scaled = (i / targetCount) * n;
      const idx = Math.floor(scaled) % n;
      const nextIdx = (idx + 1) % n;
      const ratio = scaled - Math.floor(scaled);
      const lng =
        points[idx][0] + (points[nextIdx][0] - points[idx][0]) * ratio;
      const lat =
        points[idx][1] + (points[nextIdx][1] - points[idx][1]) * ratio;
      expanded.push([lng, lat]);
    }
    points = expanded;
  }

  const arcs: number[][][] = [];
  for (let i = 0; i < sliceCount; i += 1) {
    const start = Math.floor((i * points.length) / sliceCount);
    const end =
      i === sliceCount - 1
        ? points.length - 1
        : Math.floor(((i + 1) * points.length) / sliceCount);
    const arc = points.slice(start, end + 1);
    if (arc.length >= 2) {
      arcs.push(arc);
    }
  }
  return arcs;
};

const isPointInRing = (
  point: { lng: number; lat: number },
  ring: number[][],
) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersects =
      yi > point.lat !== yj > point.lat &&
      point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
};

const distancePointToSegment = (p: number[], a: number[], b: number[]) => {
  const apx = p[0] - a[0];
  const apy = p[1] - a[1];
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const ab2 = abx * abx + aby * aby;
  if (ab2 === 0) return Math.hypot(apx, apy);
  let t = (apx * abx + apy * aby) / ab2;
  t = Math.max(0, Math.min(1, t));
  const cx = a[0] + abx * t;
  const cy = a[1] + aby * t;
  return Math.hypot(p[0] - cx, p[1] - cy);
};

export const getInteriorPointFromRing = (ring: number[][]) => {
  const points = normalizeRingPoints(ring);
  if (points.length < 3) return { lat: 0, lng: 0 };

  const avg = points.reduce(
    (acc, point) => ({ lng: acc.lng + point[0], lat: acc.lat + point[1] }),
    { lng: 0, lat: 0 },
  );
  const centroid = {
    lng: avg.lng / points.length,
    lat: avg.lat / points.length,
  };

  if (isPointInRing(centroid, points)) {
    return { lat: centroid.lat, lng: centroid.lng };
  }

  const minLng = Math.min(...points.map((point) => point[0]));
  const maxLng = Math.max(...points.map((point) => point[0]));
  const minLat = Math.min(...points.map((point) => point[1]));
  const maxLat = Math.max(...points.map((point) => point[1]));
  const gridSize = 20;

  let bestPoint = centroid;
  let bestScore = -Infinity;

  for (let y = 0; y <= gridSize; y += 1) {
    const lat = minLat + ((maxLat - minLat) * y) / gridSize;
    for (let x = 0; x <= gridSize; x += 1) {
      const lng = minLng + ((maxLng - minLng) * x) / gridSize;
      const candidate = { lng, lat };
      if (!isPointInRing(candidate, points)) continue;

      let minDist = Number.POSITIVE_INFINITY;
      for (let i = 0; i < points.length; i += 1) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        const dist = distancePointToSegment([lng, lat], a, b);
        if (dist < minDist) minDist = dist;
      }

      const centerBias = Math.hypot(lng - centroid.lng, lat - centroid.lat);
      const score = minDist - centerBias * 0.2;
      if (score > bestScore) {
        bestScore = score;
        bestPoint = candidate;
      }
    }
  }

  return { lat: bestPoint.lat, lng: bestPoint.lng };
};

export const getArcMidpoint = (arc: number[][]) => {
  if (arc.length === 0) return null;
  const midIndex = Math.floor(arc.length / 2);
  const point = arc[midIndex];
  return point ? { lng: point[0], lat: point[1] } : null;
};

export const getLabelPointAlongArc = (
  center: { lng: number; lat: number },
  arc: number[][],
  ratio: number,
) => {
  const midpoint = getArcMidpoint(arc);
  if (!midpoint) return center;
  return {
    lng: center.lng + (midpoint.lng - center.lng) * ratio,
    lat: center.lat + (midpoint.lat - center.lat) * ratio,
  };
};
