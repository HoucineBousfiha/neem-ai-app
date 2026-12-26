import { isUuid } from "@/lib/routine-schedule";
import { requireAdmin } from "@/lib/server/admin";
import { error, jsonBody } from "@/lib/server/http";
import { resolveScanReport } from "@/lib/server/scan-reports";

/** Decides a reported analysis: `{ action: "keep" | "stop" | "fixed" }`. 409 `not_allowed` when it was decided another way. */
export async function POST(request: Request, params: Record<string, string>) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const id = params.id ?? "";
  if (!isUuid(id)) return error("not_found", 404);
  const action = (await jsonBody(request))?.action;
  if (action !== "keep" && action !== "stop" && action !== "fixed") return error("invalid_action", 400);
  const result = await resolveScanReport(access.adminId, id, action);
  if (result === "not_found") return error("not_found", 404);
  if (result === "not_allowed") return error("not_allowed", 409);
  return Response.json({ ok: true });
}
