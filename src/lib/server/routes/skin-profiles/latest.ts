import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, noStore } from "@/lib/server/http";
import { latestConfirmedProfile } from "@/lib/server/skin-profiles";

/**
 * The latest confirmed skin profile: a scan from the Scan tab reuses the same starting conditions.
 * `?unconfirmed=1`: the latest profile at all (the free flow resumes from it).
 */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const profile = await latestConfirmedProfile(userId, new URL(request.url).searchParams.get("unconfirmed") === "1");
  if (!profile) return error("not_found", 404);
  return Response.json(profile, { headers: noStore });
}
