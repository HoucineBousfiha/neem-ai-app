import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, noStore } from "@/lib/server/http";
import { finishRoutineStep } from "@/lib/server/simulations";
import { isUuid } from "@/lib/routine-schedule";

/**
 * The routine step is behind the user (routine saved or skipped): from now on History opens the
 * simulation's timeline only. Repeating it is harmless.
 */
export async function POST(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  if (!isUuid(id)) return error("not_found", 404);

  if (!(await finishRoutineStep(userId, id))) return error("not_found", 404);
  return Response.json({ done: true }, { headers: noStore });
}
