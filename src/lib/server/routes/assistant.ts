import { clearConversation, conversationDto, saveConversation } from "@/lib/server/assistant";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { hasPlus } from "@/lib/server/entitlements";
import { error, noStore } from "@/lib/server/http";

/** The Neem Assistant's open conversation (Neem Plus only): its latest messages with their cards. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  if (!(await hasPlus(userId))) return error("plus_required", 402);
  return Response.json(await conversationDto(userId), { headers: noStore });
}

/** "Clear conversation": deletes the open conversation, or archives it when saved. Safe to repeat. */
export async function DELETE(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  if (!(await hasPlus(userId))) return error("plus_required", 402);
  await clearConversation(userId);
  return Response.json(await conversationDto(userId), { headers: noStore });
}

/** "Save conversation": keeps the open conversation in Saved conversations. Safe to repeat. */
export async function PATCH(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  if (!(await hasPlus(userId))) return error("plus_required", 402);
  if (!(await saveConversation(userId))) return error("nothing_to_save", 404);
  return Response.json(await conversationDto(userId), { headers: noStore });
}
