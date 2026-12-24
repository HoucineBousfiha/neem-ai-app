import { isUuid } from "@/lib/routine-schedule";
import { requireAdmin } from "@/lib/server/admin";
import { error, jsonBody } from "@/lib/server/http";
import { resolveReturn } from "@/lib/server/marketplace/returns";
import { checkReturnNote } from "@/shared/marketplace";

import { returnAnswer } from "../../../orders/[number]/return";

/**
 * An admin decides a dispute: `{ winner: "buyer" | "shop", note, warn? }`. The note (required) is
 * shown to both sides; `warn` records a warning on the shop when the buyer wins.
 */
export async function POST(request: Request, params: Record<string, string>) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const id = params.id ?? "";
  if (!isUuid(id)) return error("not_found", 404);
  const body = await jsonBody(request);
  const winner = body?.winner;
  if (winner !== "buyer" && winner !== "shop") return error("invalid_winner", 400);
  const note = checkReturnNote(body?.note, true);
  if (!note.ok || !note.note) return error("invalid_note", 400);
  const result = await resolveReturn(access.adminId, id, winner, note.note, body?.warn === true);
  return returnAnswer(result, winner === "buyer" ? "resolved_buyer" : "resolved_shop");
}
