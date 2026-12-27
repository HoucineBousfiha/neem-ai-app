import { isUuid } from "@/lib/routine-schedule";
import { focusOf } from "@/lib/simulation-focus";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, localeOf, noStore, providerFailure, readBlocked } from "@/lib/server/http";
import { canSimulate, createScan, ensureRelevance, scanDto } from "@/lib/server/product-scans";
import { parseWidths } from "@/lib/server/simulations";
import { findSkinProfile } from "@/lib/server/skin-profiles";

/**
 * "Use this photo": reads the uploaded product photo (brand, name, category, legible ingredients,
 * printed claims) and, for a usable product, how relevant it is to the given skin profile.
 * `requestId` makes it safe to resend: the photo is read once.
 */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const body = await jsonBody(request);
  if (!body || !isUuid(body.requestId)) return error("invalid_request", 400);
  const locale = localeOf(body.locale);
  const { thumb } = parseWidths(new URL(request.url).searchParams);

  try {
    const result = await createScan(userId, { requestId: body.requestId, fileId: body.fileId, locale });
    if ("error" in result && (result.error === "read_limit" || result.error === "ai_paused")) return readBlocked(result.error, result.nextAt);
    if ("error" in result) return error(result.error, result.error === "invalid_upload" ? 422 : 502);
    let scan = result.scan;

    const profile = body.skinProfileId != null ? await findSkinProfile(userId, body.skinProfileId) : null;
    // A product that says what it's for needs no judging: its short questions come next (simulation-focus.ts).
    if (profile && canSimulate(scan) && !focusOf(scan.extraction)) {
      // Relevance is a second model call: if only it fails, the product facts still come back.
      scan = await ensureRelevance(scan, profile, locale).catch((err) => {
        console.warn("Relevance failed; the app can ask again:", err instanceof Error ? err.message : err);
        return scan;
      });
    }
    return Response.json(scanDto(scan, thumb), { status: 201, headers: noStore });
  } catch (err) {
    return providerFailure(err, "Product analysis");
  }
}
