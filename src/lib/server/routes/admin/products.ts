import { requireAdmin } from "@/lib/server/admin";
import { noStore } from "@/lib/server/http";
import { type PendingProduct, pendingProducts } from "@/lib/server/marketplace/admin-products";

export type AdminProductsResponse = { products: PendingProduct[] };

/** Products shops added to the catalog that wait for review, oldest first. */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  return Response.json({ products: await pendingProducts() } satisfies AdminProductsResponse, { headers: noStore });
}
