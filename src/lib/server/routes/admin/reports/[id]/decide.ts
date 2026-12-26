import { isUuid } from "@/lib/routine-schedule";
import { requireAdmin } from "@/lib/server/admin";
import { decideReport } from "@/lib/server/content-reports";
import { error, jsonBody } from "@/lib/server/http";
import { REVIEW_NOTE_MAX } from "@/lib/server/routes/admin/shops/[id]/action";
import { isReportDecision } from "@/shared/marketplace";

/** Decides a report and every other one about the same thing: `{ decision, reason? }`; `remove` needs the reason. 409 when it was decided another way. */
export async function POST(request: Request, params: Record<string, string>) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const id = params.id ?? "";
  if (!isUuid(id)) return error("not_found", 404);
  const body = await jsonBody(request);
  if (!isReportDecision(body?.decision)) return error("invalid_decision", 400);
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
  if (reason.length > REVIEW_NOTE_MAX || (body.decision === "remove" && !reason)) return error("invalid_reason", 400);
  const result = await decideReport(access.adminId, id, body.decision, reason || null);
  if (result === "not_found") return error("not_found", 404);
  if (result === "not_allowed") return error("not_allowed", 409);
  return Response.json({ ok: true });
}
