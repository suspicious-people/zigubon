import { requestBff } from "@/lib/api-client";

import { AdminOverview } from "@/features/admin/types";

export function getAdminOverviewFromBff() {
  return requestBff<AdminOverview>("/admin/overview");
}
