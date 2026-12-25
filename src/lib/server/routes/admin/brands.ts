import { requireAdmin } from "@/lib/server/admin";
import { noStore } from "@/lib/server/http";
import { type AdminBrand, adminBrands } from "@/lib/server/marketplace/admin-data";

export type AdminBrandsResponse = { brands: AdminBrand[] };

/** Every brand, by name, with how many published products and live offers it has. */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  return Response.json({ brands: await adminBrands() } satisfies AdminBrandsResponse, { headers: noStore });
}
