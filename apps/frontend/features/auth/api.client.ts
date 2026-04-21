import { requestBackend } from "@/lib/api-client";

import { AuthMe } from "@/features/auth/types";

export function getMeFromApi() {
  return requestBackend<AuthMe>("/api/auth/me");
}
