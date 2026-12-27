"use client";

import { useSearchParams } from "next/navigation";

import { useFavorites } from "@/lib/market/favorites-store";
import { useFollows } from "@/lib/market/follows-store";

import { useMarket } from "../context";
import { CardSkeletons, GRID_BESIDE } from "../parts";
import { ProductCard } from "../product-card";
import { AccountFrame, SignInCard } from "./account-frame";
import { useMember } from "./member";
import { ShopCards } from "./shop-cards";
import { LineTabs, LoadFailed, Nothing } from "./states";

type Tab = "products" | "shops";

/** The products an account keeps, and the shops it follows with what is new in them. The tab lives in the address. */
export function FavoritesPage() {
  const { t, web, everyCityWord } = useMarket();
  const member = useMember();
  const favorites = useFavorites(everyCityWord);
  const follows = useFollows(everyCityWord);
  const tab: Tab = useSearchParams().get("tab") === "shops" ? "shops" : "products";
  const shops = follows.list.data?.shops.filter((shop) => follows.has(shop.slug));
  const open = (next: Tab) => window.history.replaceState(null, "", next === "shops" ? "?tab=shops" : window.location.pathname);
  return (
    <AccountFrame title={t("favorites.title")}>
      {member.status === "guest" ? (
        <SignInCard title={web("favGuest")} body={web("favGuestBody")} />
      ) : (
        <>
          <LineTabs
            label={t("favorites.title")}
            value={tab}
            onChange={open}
            tabs={[
              { value: "products", label: t("history.products"), count: favorites.list.data && favorites.slugs.size },
              { value: "shops", label: t("history.shops"), count: shops?.length },
            ]}
          />
          {tab === "products" ? <Products {...favorites} /> : <Shops list={follows.list} shops={shops ?? []} />}
        </>
      )}
    </AccountFrame>
  );
}

/** Those for sale in any city, newest first: a card says where it goes when it doesn't come here. A heart let go leaves at once. */
function Products({ list, slugs }: ReturnType<typeof useFavorites>) {
  const { t, href } = useMarket();
  if (list.status === "error") return <LoadFailed title={t("favorites.loadFailed")} retry={() => void list.reload()} />;
  if (list.status === "loading") return <CardSkeletons count={5} className={GRID_BESIDE} />;
  if (slugs.size === 0) return <Nothing title={t("favorites.emptyTitle")} body={t("favorites.emptyBody")} to={href("/explore")} action={t("cart.explore")} />;
  const cards = list.data.cards.filter((card) => slugs.has(card.slug));
  const away = slugs.size - cards.length;
  return (
    <>
      <div className={GRID_BESIDE}>
        {cards.map((card) => (
          <ProductCard key={card.slug} product={card} />
        ))}
      </div>
      {away > 0 && <p className="mt-5 text-[14px] text-foreground-muted">{t(away === 1 ? "favorites.awayOne" : "favorites.awayMany", { count: away })}</p>}
    </>
  );
}

/** The last one followed first, then what they put on sale lately. */
function Shops({ list, shops }: { list: ReturnType<typeof useFollows>["list"]; shops: React.ComponentProps<typeof ShopCards>["shops"] }) {
  const { t, href } = useMarket();
  if (list.status === "error") return <LoadFailed title={t("follows.loadFailed")} retry={() => void list.reload()} />;
  if (list.status === "loading") return <CardSkeletons count={5} className={GRID_BESIDE} />;
  if (shops.length === 0) return <Nothing title={t("follows.emptyTitle")} body={t("follows.emptyBody")} to={`${href("/explore")}?show=shops`} action={t("cart.explore")} />;
  return (
    <>
      <ShopCards shops={shops} />
      {list.data.newest.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-[18px] font-semibold text-heading">{t("follows.newest")}</h2>
          <div className={GRID_BESIDE}>
            {list.data.newest.map((card) => (
              <ProductCard key={card.slug} product={card} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
