import { requireAdmin } from "@/lib/server/admin";
import { error, noStore } from "@/lib/server/http";
import { type AdminPhone, adminPhones, isAdminPhoneTab } from "@/lib/server/marketplace/order-safety";

export type AdminPhonesResponse = { phones: AdminPhone[] };

/** Buyers' numbers with their order record: `?tab=care|blocked|all&q=` (q: some of the digits). */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const params = new URL(request.url).searchParams;
  const tab = params.get("tab") ?? "care";
  if (!isAdminPhoneTab(tab)) return error("invalid_tab", 400);
  return Response.json({ phones: await adminPhones(tab, (params.get("q") ?? "").slice(0, 40)) } satisfies AdminPhonesResponse, { headers: noStore });
}
