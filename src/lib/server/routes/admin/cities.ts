import { requireAdmin } from "@/lib/server/admin";
import { noStore } from "@/lib/server/http";
import { type AdminCity, adminCities } from "@/lib/server/marketplace/admin-data";

export type AdminCitiesResponse = { cities: AdminCity[] };

/** Every city, hidden ones included, in display order. */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  return Response.json({ cities: await adminCities() } satisfies AdminCitiesResponse, { headers: noStore });
}
