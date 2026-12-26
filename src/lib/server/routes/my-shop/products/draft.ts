import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, localeOf, noStore, providerFailure, readBlocked } from "@/lib/server/http";
import type { CatalogMatch } from "@/lib/server/marketplace/my-products";
import { draftProduct } from "@/lib/server/marketplace/product-draft";
import { MAX_PRODUCT_PHOTOS, type ProductDraft } from "@/shared/marketplace";

export type ProductDraftResponse = { draft: ProductDraft; matches: CatalogMatch[] };

/**
 * The AI Product Studio: reads a new product's photos (`{ photos: [ImageKit file ids], locale }`) into
 * a draft for the seller to review, with catalog products it may already be. Saves nothing.
 */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const body = await jsonBody(request);
  const photos: unknown[] = Array.isArray(body?.photos) ? body.photos : [];
  const ids = photos.filter((photo): photo is string => typeof photo === "string" && /^[\w-]{1,60}$/.test(photo));
  if (ids.length === 0 || ids.length !== photos.length || ids.length > MAX_PRODUCT_PHOTOS || new Set(ids).size !== ids.length) return error("invalid_photos", 400);
  try {
    const result = await draftProduct(userId, ids, localeOf(body?.locale));
    switch (result.status) {
      case "done": {
        const response: ProductDraftResponse = { draft: result.draft, matches: result.matches };
        return Response.json(response, { headers: noStore });
      }
      case "no_shop":
        return error("no_shop", 404);
      case "suspended":
        return error("shop_suspended", 403);
      case "photo":
        return error("invalid_photos", 422);
      case "failed":
        return error("analysis_failed", 502);
      default:
        return readBlocked(result.status, result.nextAt);
    }
  } catch (err) {
    return providerFailure(err, "Product draft");
  }
}
