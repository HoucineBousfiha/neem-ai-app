import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody } from "@/lib/server/http";
import { answerReturn } from "@/lib/server/marketplace/returns";
import { checkReturnNote } from "@/shared/marketplace";

import { ORDER_NUMBER } from "../../../orders/[number]";
import { returnAnswer } from "../../../orders/[number]/return";

/**
 * The shop answers a return on one of its orders: `{ decision: "accepted" | "refused", note? }` (a
 * refusal needs its note, which the buyer sees). 409 `not_allowed` once it was answered otherwise.
 */
export async function POST(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const number = params.number ?? "";
  if (!ORDER_NUMBER.test(number)) return error("not_found", 404);
  const body = await jsonBody(request);
  const decision = body?.decision;
  if (decision !== "accepted" && decision !== "refused") return error("invalid_decision", 400);
  const note = checkReturnNote(body?.note, decision === "refused");
  if (!note.ok) return error("invalid_note", 400);
  return returnAnswer(await answerReturn(userId, number, decision, note.note), decision);
}
