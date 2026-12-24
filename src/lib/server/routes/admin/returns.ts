import { requireAdmin } from "@/lib/server/admin";
import { noStore } from "@/lib/server/http";
import { type DisputeSummary, openDisputes } from "@/lib/server/marketplace/returns";

export type AdminReturnsResponse = { disputes: DisputeSummary[] };

/** Returns waiting for an admin's decision (disputes), oldest first. */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  return Response.json({ disputes: await openDisputes() } satisfies AdminReturnsResponse, { headers: noStore });
}
