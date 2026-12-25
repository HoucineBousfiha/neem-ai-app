import { headers } from "next/headers";
import { notFound } from "next/navigation";

import { readProduct, readShop } from "@/lib/data/marketplace";
import { currentCity } from "@/lib/market/city";

/**
 * A real 404 for an address that isn't there. The page streams its skeleton first, so its own
 * notFound() comes after a 200 was sent; the layout above answers before that. Only for a page
 * opened by its address (and search engines): moving between pages shows the skeleton at once, and
 * the page itself says when it isn't there. The read is kept, so the page doesn't ask again.
 */
export async function existsOr404(kind: "products" | "shops", slug: string) {
  if ((await headers()).get("sec-fetch-dest") === "empty") return;
  const found = kind === "products" ? await readProduct(slug, await currentCity()) : await readShop(slug);
  if (!found) notFound();
}
