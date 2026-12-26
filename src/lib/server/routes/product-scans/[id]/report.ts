import { parseProductReport } from "@/lib/product-analysis";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody } from "@/lib/server/http";
import { findScan } from "@/lib/server/product-scans";
import { reportScan } from "@/lib/server/scan-reports";

/**
 * "Report a problem with this analysis" on one of the user's scans: `{ issue, note }`. `recorded` is
 * false when the product isn't shared with anyone (the report still reaches the team through Sentry).
 */
export async function POST(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const scan = await findScan(userId, id);
  if (!scan) return error("not_found", 404);
  const report = parseProductReport(await jsonBody(request));
  if (!report) return error("invalid_report", 400);
  return Response.json({ recorded: await reportScan(scan, report) });
}
