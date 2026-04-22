import { getProfileFromApi } from "@/features/profile/api.client";
import { getProfileFromServer } from "@/features/profile/api.server";
import { USE_BFF_PROXY } from "@/lib/constants";

export function getProfileSummary() {
  return USE_BFF_PROXY ? getProfileFromServer() : getProfileFromApi();
}
