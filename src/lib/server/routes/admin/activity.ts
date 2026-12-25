import { requireAdmin } from "@/lib/server/admin";
import { noStore } from "@/lib/server/http";
import { type AdminActivity, adminActivity } from "@/lib/server/marketplace/admin-data";

export type AdminActivityResponse = { activity: AdminActivity[] };

/** The last changes made by admins. */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  return Response.json({ activity: await adminActivity() } satisfies AdminActivityResponse, { headers: noStore });
}
