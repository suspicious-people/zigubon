import { getMeFromApi } from "@/features/auth/api.client";
import { getMeFromServer } from "@/features/auth/api.server";
import { USE_BFF_PROXY } from "@/lib/constants";

export function getMe() {
  return USE_BFF_PROXY ? getMeFromServer() : getMeFromApi();
}
