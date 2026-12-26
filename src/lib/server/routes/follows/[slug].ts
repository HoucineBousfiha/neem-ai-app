import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error } from "@/lib/server/http";
import { setFollow } from "@/lib/server/marketplace/follows";
import { isSlug } from "@/lib/server/marketplace/visits";

/** Follows a shop for the signed-in buyer. Idempotent. */
export async function PUT(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const slug = params.slug ?? "";
  if (!isSlug(slug)) return error("not_found", 404);
  if (!(await setFollow(userId, slug, true))) return error("not_followed", 409);
  return new Response(null, { status: 204 });
}

/** Stops following a shop. Idempotent. */
export async function DELETE(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const slug = params.slug ?? "";
  if (!isSlug(slug)) return error("not_found", 404);
  await setFollow(userId, slug, false);
  return new Response(null, { status: 204 });
}
