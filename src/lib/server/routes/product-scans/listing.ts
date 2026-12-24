import { isUuid } from "@/lib/routine-schedule";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, localeOf, noStore } from "@/lib/server/http";
import { createListingScan } from "@/lib/server/listing-scans";
import { scanDto } from "@/lib/server/product-scans";
import { parseWidths } from "@/lib/server/simulations";

const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;

/**
 * Simulate on a listing: `{ requestId, slug, locale }` makes the product scan from the marketplace
 * product's facts (no photo, no AI reading). The relevance comes next, from
 * /api/product-scans/:id/relevance, as for a scanned product. 404 when the product isn't on sale,
 * 422 `not_simulatable` when it isn't confirmed for simulation.
 */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const body = await jsonBody(request);
  if (!body || !isUuid(body.requestId) || typeof body.slug !== "string" || !SLUG.test(body.slug)) return error("invalid_request", 400);
  const result = await createListingScan(userId, { requestId: body.requestId, slug: body.slug, locale: localeOf(body.locale) });
  if ("error" in result) return error(result.error, result.error === "not_found" ? 404 : 422);
  return Response.json(scanDto(result.scan, parseWidths(new URL(request.url).searchParams).thumb), { status: 201, headers: noStore });
}
