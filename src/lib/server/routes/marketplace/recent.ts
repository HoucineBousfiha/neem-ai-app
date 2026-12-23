import { authenticate } from "@/lib/server/clerk";
import { error, jsonBody, noStore } from "@/lib/server/http";
import { cityParam, type ListingCard } from "@/lib/server/marketplace/catalog";
import { cardsForSlugs, MAX_RECENT, parseSlugs, recordRecent } from "@/lib/server/marketplace/favorites";
import { RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";

export type RecentResponse = {
  /** Recently viewed products, newest first: the device's, or the account's when signed in. */
  slugs: string[];
  /** Those that can be bought, in the city when given (`?city=`). */
  cards: ListingCard[];
};

/**
 * Recently viewed products: `{ slugs }` from the device, newest first. Public: a guest gets cards
 * for them; signed in, they are noted on the account, and the account's list (all its devices)
 * comes back.
 */
export async function POST(request: Request) {
  return withRateLimit(request, RATE_LIMITS.catalog, async () => {
    const device = parseSlugs((await jsonBody(request))?.slugs, MAX_RECENT);
    if (!device) return error("invalid_slugs", 400);
    const userId = await authenticate(request);
    const slugs = userId ? await recordRecent(userId, device) : device;
    const body: RecentResponse = { slugs, cards: await cardsForSlugs(slugs, cityParam(request)) };
    return Response.json(body, { headers: noStore });
  });
}
