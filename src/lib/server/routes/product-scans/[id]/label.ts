import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, localeOf, noStore, providerFailure, readBlocked } from "@/lib/server/http";
import { addLabelPhoto, canSimulate, ensureRelevance, findScan, scanDto } from "@/lib/server/product-scans";
import { parseWidths } from "@/lib/server/simulations";
import { findSkinProfile } from "@/lib/server/skin-profiles";

/** Recovery: a photo of the back label / ingredient list, read together with the front photo. */
export async function POST(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const scan = await findScan(userId, id);
  if (!scan) return error("not_found", 404);
  const body = await jsonBody(request);
  const locale = localeOf(body?.locale);

  try {
    const result = await addLabelPhoto(scan, body?.fileId, locale);
    if ("error" in result && (result.error === "read_limit" || result.error === "ai_paused")) return readBlocked(result.error, result.nextAt);
    if ("error" in result) return error(result.error, result.error === "invalid_upload" ? 422 : 502);
    let updated = result.scan;
    const profile = body?.skinProfileId != null ? await findSkinProfile(userId, body.skinProfileId) : null;
    if (profile && canSimulate(updated)) updated = await ensureRelevance(updated, profile, locale).catch(() => updated);
    return Response.json(scanDto(updated, parseWidths(new URL(request.url).searchParams).thumb), { headers: noStore });
  } catch (err) {
    return providerFailure(err, "Label analysis");
  }
}
