import { requireAdmin } from "@/lib/server/admin";
import { error, jsonBody } from "@/lib/server/http";
import { editTerm } from "@/lib/server/marketplace/admin-data";
import { readTerm } from "@/lib/server/marketplace/admin-forms";

/** `{ names: { en, fr, ar }, sortOrder, active }`. 400 `invalid_<field>` names the field to fix. */
export async function POST(request: Request, params: Record<string, string>) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const id = params.id ?? "";
  const form = readTerm(await jsonBody(request));
  if (!form.ok) return error(`invalid_${form.field}`, 400);
  const result = await editTerm(access.adminId, "category", id, form.value);
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "not_allowed") return error("not_allowed", 409);
  return Response.json({ ok: true });
}
