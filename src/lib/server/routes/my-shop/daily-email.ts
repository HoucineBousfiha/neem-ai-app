import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody } from "@/lib/server/http";
import { setDailyEmail } from "@/lib/server/marketplace/daily-email";

/** `{ on }`: whether this member of the shop gets its morning email (each their own choice). */
export async function PUT(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const on = (await jsonBody(request))?.on;
  if (typeof on !== "boolean") return error("invalid_choice", 400);
  return (await setDailyEmail(userId, on)) ? new Response(null, { status: 204 }) : error("no_shop", 404);
}
