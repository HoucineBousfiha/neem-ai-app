import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error } from "@/lib/server/http";
import { setFavorite } from "@/lib/server/marketplace/favorites";
import { isSlug } from "@/lib/server/marketplace/visits";

/** Adds a product to the signed-in buyer's favorites. Idempotent. */
export async function PUT(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const slug = params.slug ?? "";
  if (!isSlug(slug)) return error("not_found", 404);
  if (!(await setFavorite(userId, slug, true))) return error("not_added", 409);
  return new Response(null, { status: 204 });
}

/** Removes a product from the signed-in buyer's favorites. Idempotent. */
export async function DELETE(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const slug = params.slug ?? "";
  if (!isSlug(slug)) return error("not_found", 404);
  await setFavorite(userId, slug, false);
  return new Response(null, { status: 204 });
}
