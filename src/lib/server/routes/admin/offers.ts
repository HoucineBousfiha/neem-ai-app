import { requireAdmin } from "@/lib/server/admin";
import { error, noStore } from "@/lib/server/http";
import { type AdminOffer, adminOffers, isAdminOfferTab } from "@/lib/server/marketplace/admin-data";

export type AdminOffersResponse = { offers: AdminOffer[] };

/** What shops sell, with prices and stock: `?tab=live|paused|hidden|out|all&q=`. */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const params = new URL(request.url).searchParams;
  const tab = params.get("tab") ?? "live";
  if (!isAdminOfferTab(tab)) return error("invalid_tab", 400);
  return Response.json({ offers: await adminOffers(tab, (params.get("q") ?? "").slice(0, 80)) } satisfies AdminOffersResponse, { headers: noStore });
}
