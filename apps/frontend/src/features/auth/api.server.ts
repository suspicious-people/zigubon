import { requestBff } from "@/lib/api-client";

import { AuthMe } from "@/features/auth/types";

export function getMeFromServer() {
  return requestBff<AuthMe>("/auth/me");
}
