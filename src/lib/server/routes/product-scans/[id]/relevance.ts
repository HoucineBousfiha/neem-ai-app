import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, localeOf, noStore, providerFailure } from "@/lib/server/http";
import { canSimulate, ensureRelevance, findScan, scanDto } from "@/lib/server/product-scans";
import { parseWidths } from "@/lib/server/simulations";
import { findSkinProfile } from "@/lib/server/skin-profiles";

/** How relevant the scanned product is to a skin profile; cached, so asking again is free. */
export async function POST(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const scan = await findScan(userId, id);
  if (!scan) return error("not_found", 404);
  if (!canSimulate(scan)) return error("product_not_usable", 422);
  const body = await jsonBody(request);
  const profile = await findSkinProfile(userId, body?.skinProfileId);
  if (!profile) return error("invalid_profile", 422);

  try {
    const updated = await ensureRelevance(scan, profile, localeOf(body?.locale));
    return Response.json(scanDto(updated, parseWidths(new URL(request.url).searchParams).thumb), { headers: noStore });
  } catch (err) {
    return providerFailure(err, "Relevance");
  }
}
