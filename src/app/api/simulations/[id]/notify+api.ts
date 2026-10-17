import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, noStore } from "@/lib/server/http";
import { requestReadyNotification } from "@/lib/server/simulation-notifications";
import { isUuid } from "@/lib/routine-schedule";

/**
 * "Notify me when it's ready": a push goes to the user's devices when the simulation completes.
 * `pending: false` when it already finished (nothing to wait for). Repeating it is harmless.
 */
export async function POST(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  if (!isUuid(id)) return error("not_found", 404);

  const pending = await requestReadyNotification(userId, id);
  if (pending === null) return error("not_found", 404);
  return Response.json({ pending }, { headers: noStore });
}
