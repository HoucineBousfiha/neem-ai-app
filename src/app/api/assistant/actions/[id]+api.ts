import { isPlausibleToday, isUuid, utcDateKey } from "@/lib/routine-schedule";
import { decideAction } from "@/lib/server/assistant";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, localeOf, noStore } from "@/lib/server/http";

const STATUS: Record<string, number> = { not_found: 404, plus_required: 402, expired: 410 };

/**
 * The user's answer on an assistant action card: `decision` "confirm" runs it (once, however often
 * it's sent), "cancel" closes it. Returns the action with its outcome, e.g. the simulation it started.
 */
export async function POST(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  if (!isUuid(id)) return error("not_found", 404);

  const body = await jsonBody(request);
  const decision = body?.decision === "confirm" || body?.decision === "cancel" ? body.decision : null;
  if (!decision) return error("invalid_request", 400);
  const today = isPlausibleToday(body?.today) ? body.today : utcDateKey(new Date());

  const result = await decideAction(userId, id, decision, { locale: localeOf(body?.locale), today });
  if ("error" in result) return error(result.error, STATUS[result.error] ?? 422);
  return Response.json(result.action, { headers: noStore });
}
