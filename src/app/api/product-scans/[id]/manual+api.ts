import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, localeOf, noStore, providerFailure, readBlocked } from "@/lib/server/http";
import { ensureRelevance, enterManually, findScan, scanDto } from "@/lib/server/product-scans";
import { parseWidths } from "@/lib/server/simulations";
import { findSkinProfile } from "@/lib/server/skin-profiles";

const clean = (value: unknown, max: number) =>
  typeof value === "string" && value.trim() ? value.trim().replace(/\s+/g, " ").slice(0, max) : null;

/** Recovery when the photo can't be read: the user types the product's brand and name. */
export async function POST(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const scan = await findScan(userId, id);
  if (!scan) return error("not_found", 404);
  const body = await jsonBody(request);
  const name = clean(body?.name, 120);
  if (!name) return error("invalid_name", 400);
  const locale = localeOf(body?.locale);

  try {
    const result = await enterManually(scan, { brand: clean(body?.brand, 80), name }, locale);
    if ("error" in result && (result.error === "read_limit" || result.error === "ai_paused")) return readBlocked(result.error, result.nextAt);
    if ("error" in result) return error(result.error, 502);
    let updated = result.scan;
    const profile = body?.skinProfileId != null ? await findSkinProfile(userId, body.skinProfileId) : null;
    if (profile) updated = await ensureRelevance(updated, profile, locale).catch(() => updated);
    return Response.json(scanDto(updated, parseWidths(new URL(request.url).searchParams).thumb), { headers: noStore });
  } catch (err) {
    return providerFailure(err, "Manual product entry");
  }
}
