import { isUuid } from "@/lib/routine-schedule";
import { requireAdmin } from "@/lib/server/admin";
import { error, jsonBody } from "@/lib/server/http";
import { editOrderContact } from "@/lib/server/marketplace/admin-data";
import { readOrderContact } from "@/lib/server/marketplace/admin-forms";

/** Corrects the buyer's name, phone and address until the order ships. 400 `invalid_<field>` names the field to fix. */
export async function POST(request: Request, params: Record<string, string>) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const id = params.id ?? "";
  if (!isUuid(id)) return error("not_found", 404);
  const form = readOrderContact(await jsonBody(request));
  if (!form.ok) return error(`invalid_${form.field}`, 400);
  const result = await editOrderContact(access.adminId, id, form.value);
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "not_allowed") return error("not_allowed", 409);
  return Response.json({ ok: true });
}
