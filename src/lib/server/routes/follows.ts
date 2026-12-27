import { authenticate, unauthorized } from "@/lib/server/clerk";
import { noStore } from "@/lib/server/http";
import { areaParam } from "@/lib/server/marketplace/catalog";
import { type Follows, follows } from "@/lib/server/marketplace/follows";

export type FollowsResponse = Follows;

/** The shops the signed-in buyer follows, and what is new in them (`?city=`: delivered there). */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const body: FollowsResponse = await follows(userId, areaParam(request));
  return Response.json(body, { headers: noStore });
}
