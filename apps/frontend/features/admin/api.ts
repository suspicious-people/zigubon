import { getAdminOverviewFromApi } from "@/features/admin/api.client";
import { getAdminOverviewFromBff } from "@/features/admin/api.bff";

const USE_BFF = process.env.NEXT_PUBLIC_USE_BFF !== "false";

export function getAdminOverview() {
  return USE_BFF ? getAdminOverviewFromBff() : getAdminOverviewFromApi();
}
