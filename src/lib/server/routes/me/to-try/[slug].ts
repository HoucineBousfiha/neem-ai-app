import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error } from "@/lib/server/http";
import { forgetToTry, keepToTry } from "@/lib/server/marketplace/to-try";
import { isSlug } from "@/lib/server/marketplace/visits";

/** Keeps a product to simulate in the app. Idempotent. */
export async function PUT(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const slug = params.slug ?? "";
  if (!isSlug(slug) || !(await keepToTry(userId, slug))) return error("not_simulatable", 404);
  return new Response(null, { status: 204 });
}

/** No longer waiting. Idempotent. */
export async function DELETE(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const slug = params.slug ?? "";
  if (!isSlug(slug)) return error("not_found", 404);
  await forgetToTry(userId, slug);
  return new Response(null, { status: 204 });
}
