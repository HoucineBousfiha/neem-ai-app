import { authenticate, unauthorized } from "@/lib/server/clerk";
import { requestDataCopy } from "@/lib/server/data-copy";
import { error, jsonBody, localeOf } from "@/lib/server/http";

/** "Request a copy of my data": emails the account a private link, `{ locale }`. 429 `too_many`, 409 `no_email`, 502 when it couldn't be sent. */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const locale = localeOf((await jsonBody(request))?.locale);
  try {
    const result = await requestDataCopy(userId, locale);
    if (result === "too_many") return error("too_many", 429);
    if (result === "no_email") return error("no_email", 409);
    return Response.json({ ok: true });
  } catch (err) {
    console.error("The data copy email failed:", err);
    return error("not_sent", 502);
  }
}
