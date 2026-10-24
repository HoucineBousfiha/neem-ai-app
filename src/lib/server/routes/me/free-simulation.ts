import { authenticate, unauthorized } from "@/lib/server/clerk";
import { completeFreeSimulation } from "@/lib/server/free-credit";

/** "Go to Home" after saving the free simulation: the onboarding flow is done for good. Idempotent. */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  await completeFreeSimulation(userId);
  return Response.json({ status: "completed" });
}
