import { readSearch } from "@/lib/data/marketplace";
import { currentCity } from "@/lib/market/city";

import { MoreRail } from "./more-rail";

/** Products to go on with, under a page that would otherwise end (an empty cart, a product that is gone). */
export async function MoreProducts() {
  const { cards } = await readSearch("ai=0", await currentCity());
  return <MoreRail products={cards.slice(0, 16)} />;
}
