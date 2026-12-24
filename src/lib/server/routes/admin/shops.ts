import { requireAdmin } from "@/lib/server/admin";
import { error, noStore } from "@/lib/server/http";
import { type AdminShop, adminShops, isAdminShopTab } from "@/lib/server/marketplace/admin-shops";

export type AdminShopsResponse = { shops: AdminShop[] };

/** Shops in one state (`?tab=pending|approved|suspended|rejected`), with what an admin decides on. */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const tab = new URL(request.url).searchParams.get("tab") ?? "pending";
  if (!isAdminShopTab(tab)) return error("invalid_tab", 400);
  return Response.json({ shops: await adminShops(tab) } satisfies AdminShopsResponse, { headers: noStore });
}
