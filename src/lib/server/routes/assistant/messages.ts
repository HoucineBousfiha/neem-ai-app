import { ASSISTANT_MAX_MESSAGE } from "@/lib/assistant-types";
import { isPlausibleToday, isUuid, utcDateKey } from "@/lib/routine-schedule";
import { replyTo } from "@/lib/server/assistant";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, localeOf, noStore, providerFailure } from "@/lib/server/http";
import { parseArea } from "@/shared/marketplace/area";

const STATUS: Record<string, number> = {
  plus_required: 402,
  daily_limit: 429,
  reply_in_progress: 409,
  account_not_ready: 409,
  ai_paused: 503,
};

/**
 * Sends one message to the Neem Assistant and returns its reply (a few seconds: the model reads the
 * user's data through its tools). `requestId` makes a resend safe: it returns the same reply.
 * `today` is the user's local day, for their routine's tasks; `city` is the cities they look at
 * and where they have products delivered (older app versions don't send it: products from every city then).
 */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const body = await jsonBody(request);
  if (!body || !isUuid(body.requestId)) return error("invalid_request", 400);
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text || text.length > ASSISTANT_MAX_MESSAGE) return error("invalid_message", 400);
  const today = isPlausibleToday(body.today) ? body.today : utcDateKey(new Date());

  try {
    const result = await replyTo(userId, { requestId: body.requestId, text, locale: localeOf(body.locale), today, area: parseArea(body.city) });
    if ("error" in result) return error(result.error, STATUS[result.error] ?? 422);
    return Response.json(result, { headers: noStore });
  } catch (err) {
    return providerFailure(err, "Assistant reply");
  }
}
