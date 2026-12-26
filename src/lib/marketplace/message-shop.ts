import { useCallback } from "react";

import { useRequireAccount } from "@/lib/require-account";
import type { ChatAbout } from "@/shared/marketplace";

import { openShopChat } from "./chats";
import { useMyShop } from "./my-shop";

/**
 * Opens the chat with a shop, after signing in when needed. Null on one's own shop: nobody writes to
 * themselves.
 */
export function useMessageShop(shop: { slug: string; name: string } | undefined) {
  const requireAccount = useRequireAccount();
  const { shop: mine } = useMyShop();
  const slug = shop?.slug;
  const name = shop?.name;
  const own = mine.status === "ready" && mine.shop?.slug === slug;
  const open = useCallback((about: ChatAbout | null = null) => slug && requireAccount(() => openShopChat({ slug, name: name ?? "" }, about)), [slug, name, requireAccount]);
  return slug && !own ? open : null;
}
