import { authenticate, unauthorized } from "@/lib/server/clerk";
import { noStore } from "@/lib/server/http";
import { cityParam, type ListingCard } from "@/lib/server/marketplace/catalog";
import { favoriteCards, favoriteSlugs } from "@/lib/server/marketplace/favorites";

export type FavoritesResponse = {
  /** Every favorite, newest first (the hearts). */
  slugs: string[];
  /** The favorites that can be bought, in the city when given (`?city=`). */
  cards: ListingCard[];
};

/** The signed-in buyer's favorites. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const [slugs, cards] = await Promise.all([favoriteSlugs(userId), favoriteCards(userId, cityParam(request))]);
  const body: FavoritesResponse = { slugs, cards };
  return Response.json(body, { headers: noStore });
}
