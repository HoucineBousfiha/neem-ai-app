"use client";

import { LoveIcon } from "@/components/icons";
import { saveFavorite } from "@/lib/market/favorites-store";

import { useKept, useMarket } from "./context";

type Kept = { slug: string; name: string; imagePath: string | null; icon: string | null; simulatable: boolean };

/** Keeps a product in the account's favorites, or lets it go, at once. A guest signs in first, then it is kept. */
export function Heart({ product, large = false, className = "" }: { product: Kept; large?: boolean; className?: string }) {
  const { t, href, notify, requireAccount } = useMarket();
  const on = useKept().has(product.slug);
  const id = `favorite:${product.slug}`;
  const change = async (keep: boolean) => {
    if (keep) notify({ id, tone: "good", title: t("alerts.favoriteSaved"), action: { label: t("alerts.view"), href: href("/account/favorites") } });
    else notify({ id, tone: "info", title: t("alerts.favoriteRemoved"), action: { label: t("alerts.undo"), run: () => void change(true) } });
    if (!(await saveFavorite(product.slug, keep))) notify({ id, tone: "bad", title: t("alerts.favoriteFailed"), body: t("alerts.offlineBody") });
  };
  const label = `${t(on ? "card.unfavourite" : "card.favourite")}: ${product.name}`;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={t(on ? "card.unfavourite" : "card.favourite")}
      onClick={() => requireAccount({ kind: "favorite", product }, () => void change(!on))}
      className={`flex items-center justify-center rounded-full active:brightness-90 ${large ? "size-11" : "size-9 after:absolute after:-inset-1"} ${on ? "text-[var(--neem-alert-error)]" : "text-foreground-muted hover:text-heading"} ${className}`}>
      <LoveIcon size={large ? 22 : 19} filled={on} />
    </button>
  );
}
