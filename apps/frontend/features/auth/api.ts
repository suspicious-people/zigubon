import { getMeFromApi } from "@/features/auth/api.client";
import { getMeFromBff } from "@/features/auth/api.bff";

const USE_BFF = process.env.NEXT_PUBLIC_USE_BFF !== "false";

export function getMe() {
  return USE_BFF ? getMeFromBff() : getMeFromApi();
}
