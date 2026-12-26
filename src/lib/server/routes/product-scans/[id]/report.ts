import { parseProductReport } from "@/lib/product-analysis";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { createReport } from "@/lib/server/content-reports";
import { error, jsonBody } from "@/lib/server/http";

/** The address earlier versions of the app report a product analysis to (`{ issue, note }`); now it is `POST /api/reports`. */
export async function POST(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const report = parseProductReport(await jsonBody(request));
  if (!report) return error("invalid_report", 400);
  const saved = await createReport({ id: crypto.randomUUID(), kind: "analysis", subject: id ?? "", ...report, day: null, locale: "en", platform: "ios", appVersion: null, inSentry: true }, { userId, guestId: null });
  return saved === "saved" ? Response.json({ recorded: true }) : error("not_found", 404);
}
