import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, noStore } from "@/lib/server/http";
import { findScan, scanDto } from "@/lib/server/product-scans";
import { parseWidths } from "@/lib/server/simulations";

/** One of the user's product scans (someone else's looks exactly like a missing one). */
export async function GET(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const scan = await findScan(userId, id);
  if (!scan) return error("not_found", 404);
  return Response.json(scanDto(scan, parseWidths(new URL(request.url).searchParams).thumb), { headers: noStore });
}
