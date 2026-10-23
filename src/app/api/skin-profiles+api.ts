import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, localeOf, noStore, providerFailure, readBlocked } from "@/lib/server/http";
import { createSkinProfile, parseDescribeRequest } from "@/lib/server/skin-profiles";

/**
 * "Continue" on the describe-skin screen: reads the description and chips into a skin profile
 * (structured output, in any of the app's languages). Not a diagnosis: cosmetic concerns only.
 */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const body = await jsonBody(request);
  const input = parseDescribeRequest(body);
  if (!input) return error("invalid_description", 400);

  try {
    const result = await createSkinProfile(userId, { ...input, locale: localeOf(body?.locale) });
    if ("error" in result && (result.error === "read_limit" || result.error === "ai_paused")) return readBlocked(result.error, result.nextAt);
    if ("error" in result) return error(result.error, result.error === "account_not_ready" ? 409 : 422);
    return Response.json(result.profile, { status: 201, headers: noStore });
  } catch (err) {
    return providerFailure(err, "Skin profile");
  }
}
