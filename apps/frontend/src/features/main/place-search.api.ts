import { requestBff } from "@/lib/api-client";
import type { PlaceSearchResult } from "@/features/main/components/globe/lib/globe.types";

type PlaceSearchResponse = {
  results: PlaceSearchResult[];
};

export async function searchPlacesByText(query: string) {
  const trimmed = query.trim();
  if (!trimmed) return [] as PlaceSearchResult[];

  const response = await requestBff<PlaceSearchResponse>("/place-search", {
    query: { q: trimmed },
  });
  return response.results ?? [];
}
