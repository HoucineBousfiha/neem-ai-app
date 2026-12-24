import { requireAdmin } from "@/lib/server/admin";
import { noStore } from "@/lib/server/http";
import { type PendingVerification, pendingVerifications } from "@/lib/server/marketplace/verification";

export type AdminVerificationsResponse = { verifications: PendingVerification[] };

/** Verified badge requests waiting for an admin, oldest first, with signed links to the documents. */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  return Response.json({ verifications: await pendingVerifications() } satisfies AdminVerificationsResponse, { headers: noStore });
}
