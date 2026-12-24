import { isUuid } from "@/lib/routine-schedule";
import { requireAdmin } from "@/lib/server/admin";
import { error, jsonBody } from "@/lib/server/http";
import { mergeCatalogProducts } from "@/lib/server/marketplace/admin-catalog";

/**
 * Merges this product (a duplicate) into `{ into }`, a published product. 409 `conflict` with the
 * shops that sell both, `not_allowed` when either can't take part.
 */
export async function POST(request: Request, params: Record<string, string>) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const id = params.id ?? "";
  const into = (await jsonBody(request))?.into;
  if (!isUuid(id)) return error("not_found", 404);
  if (typeof into !== "string" || !isUuid(into)) return error("invalid_into", 400);
  const result = await mergeCatalogProducts(access.adminId, id, into);
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "same") return error("same_product", 400);
  if (result.status === "not_allowed") return error("not_allowed", 409);
  if (result.status === "conflict") return Response.json({ error: "conflict", shops: result.shops }, { status: 409 });
  return Response.json({ ok: true, offersMoved: result.offersMoved, variantsMoved: result.variantsMoved });
}
