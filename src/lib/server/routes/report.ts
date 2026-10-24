import { authenticate, unauthorized } from "@/lib/server/clerk";
import { hasPlus } from "@/lib/server/entitlements";
import { error, noStore } from "@/lib/server/http";
import { reportData } from "@/lib/server/report";

/**
 * The Skincare Report's records: only the signed-in user's own, read without any model call. The
 * app lays out and prints the PDF itself, so the document never sits on a server or a public URL.
 * Neem Plus (checked here, whatever the app shows): Neem Free gets 402 and the app opens the plans.
 */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  if (!(await hasPlus(userId))) return error("plus_required", 402);

  const data = await reportData(userId);
  if (!data) return error("account_not_ready", 409);
  return Response.json(data, { headers: noStore });
}
