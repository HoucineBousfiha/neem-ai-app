import { listSavedConversations } from "@/lib/server/assistant";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { hasPlus } from "@/lib/server/entitlements";
import { error, noStore } from "@/lib/server/http";

/** Saved conversations (Neem Plus), latest saved first. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  if (!(await hasPlus(userId))) return error("plus_required", 402);
  return Response.json({ conversations: await listSavedConversations(userId) }, { headers: noStore });
}
