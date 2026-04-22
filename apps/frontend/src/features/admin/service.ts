import { getAdminOverviewFromApi } from "@/features/admin/api.client";
import { getAdminOverviewFromServer } from "@/features/admin/api.server";
import { USE_BFF_PROXY } from "@/lib/constants";

export function getAdminOverview() {
  return USE_BFF_PROXY ? getAdminOverviewFromServer() : getAdminOverviewFromApi();
}
