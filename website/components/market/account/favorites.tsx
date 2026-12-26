"use client";

import { useFavorites } from "@/lib/market/favorites-store";

import { useMarket } from "../context";
import { CardSkeletons, GRID_BESIDE } from "../parts";
import { ProductCard } from "../product-card";
import { AccountFrame, SignInCard } from "./account-frame";
import { useMember } from "./member";
import { LoadFailed, Nothing } from "./states";

/** The account's favorites that can be bought in the city, newest first. A heart let go leaves at once. */
export function FavoritesPage() {
  const { t, web, href, city, cityName } = useMarket();
  const member = useMember();
  const { list, slugs } = useFavorites(city);
  const cards = list.data?.cards.filter((card) => slugs.has(card.slug)) ?? [];
  const away = slugs.size - cards.length;
  return (
    <AccountFrame title={t("favorites.title")}>
      {member.status === "guest" ? (
        <SignInCard title={web("favGuest")} body={web("favGuestBody")} />
      ) : list.status === "error" ? (
        <LoadFailed title={t("favorites.loadFailed")} retry={() => void list.reload()} />
      ) : list.status === "loading" ? (
        <CardSkeletons count={5} className={GRID_BESIDE} />
      ) : slugs.size === 0 ? (
        <Nothing title={t("favorites.emptyTitle")} body={t("favorites.emptyBody")} to={href("/explore")} action={t("cart.explore")} />
      ) : (
        <>
          <div className={GRID_BESIDE}>
            {cards.map((card) => (
              <ProductCard key={card.slug} product={card} />
            ))}
          </div>
          {away > 0 && <p className="mt-5 text-[14px] text-foreground-muted">{t(away === 1 ? "favorites.awayOne" : "favorites.awayMany", { count: away, city: cityName })}</p>}
        </>
      )}
    </AccountFrame>
  );
}
