import { authenticate, unauthorized } from "@/lib/server/clerk";
import { noStore, readBlocked } from "@/lib/server/http";
import { uploadAuth } from "@/lib/server/imagekit";
import { uploadSlot } from "@/lib/server/usage-limits";

/**
 * Signed upload parameters for one product photo (ImageKit client upload). The app uploads it as
 * a private file into the user's scans folder; the private key never leaves the server. Counted
 * per user per 24 hours (`?for=chat` puts it in the folder of what is sent in chats), so one account can't fill the storage (usage-limits.ts).
 */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const slot = await uploadSlot(userId);
  if ("blocked" in slot) return readBlocked(slot.blocked, slot.nextAt ?? null);
  return Response.json(uploadAuth(userId, new URL(request.url).searchParams.get("for") === "chat" ? "chats" : "scans"), { headers: noStore });
}
