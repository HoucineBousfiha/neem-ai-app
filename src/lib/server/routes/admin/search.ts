import { requireAdmin } from "@/lib/server/admin";
import { noStore } from "@/lib/server/http";
import { type AdminFound, adminSearch } from "@/lib/server/marketplace/admin-data";

export type AdminSearchResponse = { results: AdminFound[] };

/** `?q=`: a few orders, shops, products and accounts that match. */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 80);
  return Response.json({ results: await adminSearch(q) } satisfies AdminSearchResponse, { headers: noStore });
}
