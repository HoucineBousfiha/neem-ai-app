import { requireAdmin } from "@/lib/server/admin";
import { noStore } from "@/lib/server/http";
import { type AdminCorrection, adminCorrections } from "@/lib/server/marketplace/corrections";

export type AdminCorrectionsResponse = { corrections: AdminCorrection[] };

/** Shops' open suggested corrections, oldest first, each change next to the product's current value. */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  return Response.json({ corrections: await adminCorrections() } satisfies AdminCorrectionsResponse, { headers: noStore });
}
