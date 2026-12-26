"use client";

import type { ChatAbout } from "@neem/marketplace";
import { useRouter } from "next/navigation";

import { ChatIcon } from "@/components/icons";
import { askAbout } from "@/lib/chat/store";
import { useResource } from "@/lib/market/resource";

import type { ShopState } from "./account/places";
import { useMarket } from "./context";
import { SECONDARY } from "./parts";

/** Opens the chat with a shop, about a product or an order, after signing in when needed. Not on one's own shop. */
export function MessageShop({ shop, about = null, label, className = "" }: { shop: { slug: string; name: string; logoPath: string | null }; about?: ChatAbout | null; /** "Ask the shop" beside a product. */ label?: "askShop"; className?: string }) {
  const { t, href, requireAccount } = useMarket();
  const router = useRouter();
  const mine = useResource<{ shop: (NonNullable<ShopState["shop"]> & { slug?: string }) | null }>("my-shop").data?.shop;
  if (mine?.slug === shop.slug) return null;
  return (
    <button
      type="button"
      aria-label={t("chat.messageShop", { shop: shop.name })}
      onClick={() =>
        requireAccount({ kind: "message", shop }, () => {
          askAbout(shop, about);
          router.push(`${href("/account/messages")}?with=${encodeURIComponent(shop.slug)}`);
        })
      }
      className={`${SECONDARY} [&>svg]:shrink-0 ${className}`}>
      <ChatIcon size={17} /> {t(`chat.${label ?? "message"}`)}
    </button>
  );
}
