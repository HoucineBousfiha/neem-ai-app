import { openDataCopy } from "@/lib/server/data-copy";
import { error, jsonBody, noStore } from "@/lib/server/http";
import { isOrderToken, RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";

/**
 * What the private link in the "copy of your data" email opens: `{ token }` gives `{ data, images }`.
 * No sign-in: the link is the key, for 3 days. In the body, not the address, so it's in no log.
 */
export async function POST(request: Request) {
  return withRateLimit(request, RATE_LIMITS.dataCopy, async () => {
    const token = (await jsonBody(request))?.token;
    if (!isOrderToken(token)) return error("not_found", 404);
    const copy = await openDataCopy(token);
    if (!copy) return error("not_found", 404);
    return new Response(`{"data":${copy.data},"images":${JSON.stringify(copy.images)}}`, { headers: { ...noStore, "Content-Type": "application/json", "Referrer-Policy": "no-referrer" } });
  });
}
