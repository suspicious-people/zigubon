import { GlobeCountryPoint } from "@/features/globe/types";

export function toCountryMap(points: GlobeCountryPoint[]) {
  return new Map(points.map((point) => [point.countryCode, point]));
}
