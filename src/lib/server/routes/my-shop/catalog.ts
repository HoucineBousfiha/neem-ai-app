import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, noStore } from "@/lib/server/http";
import { type CatalogMatches, matchCatalog } from "@/lib/server/marketplace/my-products";

export type CatalogMatchesResponse = CatalogMatches;

/** "Is it one of these?": catalog products and brands like `?q=`, for a shop listing a product. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const q = new URL(request.url).searchParams.get("q") ?? "";
  const matches = await matchCatalog(userId, q);
  if (!matches) return error("no_shop", 404);
  const body: CatalogMatchesResponse = matches;
  return Response.json(body, { headers: noStore });
}
