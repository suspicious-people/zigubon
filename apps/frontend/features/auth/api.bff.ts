import { requestBff } from "@/lib/api-client";

import { AuthMe } from "@/features/auth/types";

export function getMeFromBff() {
  return requestBff<AuthMe>("/auth/me");
}
