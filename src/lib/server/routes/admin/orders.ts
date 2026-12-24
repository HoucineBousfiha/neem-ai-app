import { requireAdmin } from "@/lib/server/admin";
import { error, noStore } from "@/lib/server/http";
import { type AdminOrder, adminOrders, isAdminOrderTab, readOrderCursor } from "@/lib/server/marketplace/admin-orders";

export type AdminOrdersResponse = { orders: AdminOrder[]; next: string | null };

/** Orders, read-only: `?tab=open|delivered|closed|all&q=&before=` (before: the previous answer's `next`). */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const params = new URL(request.url).searchParams;
  const tab = params.get("tab") ?? "open";
  if (!isAdminOrderTab(tab)) return error("invalid_tab", 400);
  const q = (params.get("q") ?? "").slice(0, 80);
  const raw = params.get("before");
  const before = raw === null ? null : readOrderCursor(raw);
  if (raw !== null && !before) return error("invalid_before", 400);
  return Response.json((await adminOrders(tab, q, before)) satisfies AdminOrdersResponse, { headers: noStore });
}
