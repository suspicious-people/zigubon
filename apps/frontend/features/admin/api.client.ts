import { requestBackend } from "@/lib/api-client";

import { AdminOverview } from "@/features/admin/types";

export function getAdminOverviewFromApi() {
  return requestBackend<AdminOverview>("/api/admin/overview");
}
