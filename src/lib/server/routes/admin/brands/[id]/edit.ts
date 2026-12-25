import { isUuid } from "@/lib/routine-schedule";
import { requireAdmin } from "@/lib/server/admin";
import { error, jsonBody } from "@/lib/server/http";
import { editBrand } from "@/lib/server/marketplace/admin-data";
import { readBrand } from "@/lib/server/marketplace/admin-forms";

/** `{ name, active }`. 409 `name_taken` when another brand has the name. 400 `invalid_<field>` names the field to fix. */
export async function POST(request: Request, params: Record<string, string>) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const id = params.id ?? "";
  if (!isUuid(id)) return error("not_found", 404);
  const form = readBrand(await jsonBody(request));
  if (!form.ok) return error(`invalid_${form.field}`, 400);
  const result = await editBrand(access.adminId, id, form.value);
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "not_allowed") return error("not_allowed", 409);
  if (result.status === "taken") return error("name_taken", 409);
  return Response.json({ ok: true });
}
