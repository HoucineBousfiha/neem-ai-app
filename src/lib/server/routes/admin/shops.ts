import { requireAdmin } from "@/lib/server/admin";
import { error, noStore } from "@/lib/server/http";
import { type AdminShop, adminShops, isAdminShopTab } from "@/lib/server/marketplace/admin-shops";

export type AdminShopsResponse = { shops: AdminShop[] };

/** Shops in one state (`?tab=pending|approved|suspended|rejected|draft|all&q=`), with what an admin decides on. */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const params = new URL(request.url).searchParams;
  const tab = params.get("tab") ?? "pending";
  if (!isAdminShopTab(tab)) return error("invalid_tab", 400);
  return Response.json({ shops: await adminShops(tab, (params.get("q") ?? "").slice(0, 80)) } satisfies AdminShopsResponse, { headers: noStore });
}
