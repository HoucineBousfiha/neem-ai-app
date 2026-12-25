import { isUuid } from "@/lib/routine-schedule";
import { requireAdmin } from "@/lib/server/admin";
import { error, jsonBody } from "@/lib/server/http";
import { editOffer } from "@/lib/server/marketplace/admin-data";
import { readOfferLines } from "@/lib/server/marketplace/admin-forms";

/** Corrects prices and stock: `{ variants: [{ id, price, stock }] }`. 409 when stock would go under what open orders hold. 400 `invalid_<field>` names the field to fix. */
export async function POST(request: Request, params: Record<string, string>) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const id = params.id ?? "";
  if (!isUuid(id)) return error("not_found", 404);
  const form = readOfferLines(await jsonBody(request));
  if (!form.ok) return error(`invalid_${form.field}`, 400);
  const result = await editOffer(access.adminId, id, form.value);
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "not_allowed") return error("not_allowed", 409);
  return Response.json({ ok: true });
}
