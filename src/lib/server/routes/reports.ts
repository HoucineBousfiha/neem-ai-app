import { authenticate, unauthorized } from "@/lib/server/clerk";
import { createReport } from "@/lib/server/content-reports";
import { error, jsonBody } from "@/lib/server/http";
import { guestIdOf, missingGuest, RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";
import { isPublicReport, parseReport } from "@/shared/marketplace";

/**
 * Reports something: a product, a shop, a review, an AI result or a problem with Neem (the fields are
 * `Report`, shared/marketplace/reports.ts). Without an account only what the marketplace shows.
 */
export async function POST(request: Request) {
  return withRateLimit(request, RATE_LIMITS.report, async () => {
    const report = parseReport(await jsonBody(request));
    if (!report) return error("invalid_report", 400);
    const userId = request.headers.has("authorization") ? await authenticate(request) : null;
    if (!userId && !isPublicReport(report.kind)) return unauthorized();
    const guestId = guestIdOf(request);
    if (!userId && !guestId) return missingGuest();
    const result = await createReport(report, userId ? { userId, guestId: null } : { userId: null, guestId: guestId! });
    return result === "saved" ? Response.json({ ok: true }) : error("not_found", 404);
  });
}
