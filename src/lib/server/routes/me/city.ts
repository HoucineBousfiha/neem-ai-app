import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody } from "@/lib/server/http";
import { cityOf } from "@/lib/server/marketplace/catalog";
import { saveArea, saveDeliveryCity } from "@/lib/server/user-area";
import { parseArea } from "@/shared/marketplace/area";

/**
 * The cities this person looks at and where their orders go, for every device they use (PLAN.md 7.13,
 * 7.17): `{ area }`, one word. Apps from before several cities send `{ cityId }`, the delivery city alone.
 */
export async function PUT(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const body = await jsonBody(request);
  const cityId = cityOf(body?.cityId);
  const saved = body?.area !== undefined ? await saveArea(userId, parseArea(body.area)) : cityId !== null && (await saveDeliveryCity(userId, cityId));
  return saved ? new Response(null, { status: 204 }) : error("invalid_city", 400);
}
