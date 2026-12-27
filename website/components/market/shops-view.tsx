"use client";

import { pickLocalized } from "@neem/marketplace";
import type { ShopList, ShopListing } from "@neem/lib/server/marketplace/catalog";
import { useRouter } from "next/navigation";
import { useMemo, useOptimistic, useTransition } from "react";

import { DealFlame, VerifiedIcon } from "@/components/icons";
import { withParam } from "@/lib/market/filters";

import { useMarket } from "./context";
import { Check, Group } from "./explore-filters";
import { ExploreTabs } from "./explore-tabs";
import { CategoryChips } from "./explore-view";
import { useFollowScroll } from "./follow-scroll";
import { CARD, Message, ProductImage, RatingStar, SECONDARY, ShopLogo, SHOP_GRID } from "./parts";
import { ReadyLink } from "./product-link";

/**
 * Explore's shops (PLAN.md 7.16), best first, each with a few of its products. The same page as the
 * products: the category and what is on stay in the address, beside the list on a computer and over
 * it on a phone.
 */
export function ShopsView({ query, list }: { query: string; list: ShopList }) {
  const { t, href, cityName, chooseCity, categories } = useMarket();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [shownQuery, setShownQuery] = useOptimistic(query);
  const params = useMemo(() => new URLSearchParams(shownQuery), [shownQuery]);
  const side = useFollowScroll();
  const go = (next: URLSearchParams) =>
    startTransition(() => {
      setShownQuery(next.toString());
      router.push(`${href("/explore")}?${next}`, { scroll: false });
    });

  const { shops, total, facets } = list;
  const category = categories.find((entry) => entry.id === params.get("category"));
  const everywhere = params.get("all") === "1";
  const narrowed = params.has("deal") || params.has("verified");
  const filters = [
    { key: "verified", label: t("shops.verified"), icon: <VerifiedIcon size={18} className="shrink-0 text-mark" />, count: facets.verified },
    { key: "deal", label: t("explore.deals"), icon: <DealFlame size={18} />, count: facets.deals },
  ].map((filter) => ({ ...filter, on: params.get(filter.key) === "1", set: (on: boolean) => go(withParam(params, { [filter.key]: on ? "1" : null })) }));
  const clear = () => go(withParam(params, { deal: null, verified: null }));
  const placeStyle = (on: boolean) => `py-1 underline-offset-4 hover:underline ${on ? "font-semibold text-mark" : ""}`;

  return (
    <div>
      <div className="mb-4 md:hidden">
        <CategoryChips params={params} go={go} />
      </div>
      <ExploreTabs params={params} show="shops" />
      <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.01em] text-heading sm:text-[34px] rtl:text-right rtl:tracking-normal">{category?.name ?? t("shops.all")}</h1>
      <p aria-live="polite" className="mt-1 text-[14.5px] leading-snug text-foreground-muted">
        {t(total === 1 ? "shops.countOne" : "shops.countMany", { count: total })}
        {" · "}
        <button type="button" onClick={everywhere ? () => go(withParam(params, { all: null })) : chooseCity} className={placeStyle(!everywhere)}>
          {t("explore.deliversTo", { city: cityName })}
        </button>
        {" · "}
        <button type="button" aria-pressed={everywhere} onClick={() => go(withParam(params, { all: everywhere ? null : "1" }))} className={placeStyle(everywhere)}>
          {t("explore.allCities")}
        </button>
      </p>

      <div className="mt-4 lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-8">
        <aside ref={side} aria-label={t("explore.filters")} className="sticky top-[calc(var(--bar)+16px)] mb-4 hidden h-fit rounded-xl border border-line bg-surface p-4 lg:block">
          <div className="mb-1 flex h-9 items-center justify-between">
            <h2 className="text-[17px] font-semibold text-heading">{t("explore.filters")}</h2>
            {narrowed && (
              <button type="button" onClick={clear} className="h-9 text-[14px] font-semibold text-mark underline-offset-4 hover:underline">
                {t("explore.clearAll")}
              </button>
            )}
          </div>
          <div className="divide-y divide-line [&>*]:py-3.5 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
            <div role="group" aria-label={t("explore.showOnlyTitle")}>
              {filters.map((filter) => (
                <Check key={filter.key} label={filter.label} icon={filter.icon} count={filter.count} checked={filter.on} onChange={filter.set} />
              ))}
            </div>
            <Group title={t("explore.categoryTitle")}>
              <Check radio label={t("explore.allCategories")} checked={!category} onChange={() => go(withParam(params, { category: null }))} />
              {categories
                .filter((entry) => entry.parentId === null)
                .map((entry) => (
                  <Check key={entry.id} radio label={entry.name} checked={category?.id === entry.id} onChange={() => go(withParam(params, { category: entry.id }))} />
                ))}
            </Group>
          </div>
        </aside>

        <div className="min-w-0">
          <div role="group" aria-label={t("explore.showOnlyTitle")} className="mb-4 flex gap-2 lg:hidden">
            {filters.map((filter) => (
              <button
                key={filter.key}
                type="button"
                aria-pressed={filter.on}
                disabled={filter.count === 0 && !filter.on}
                onClick={() => filter.set(!filter.on)}
                className={`flex h-10 items-center gap-1.5 rounded-full border px-4 text-[14px] font-medium disabled:opacity-50 ${filter.on ? "border-mark bg-highlight font-semibold text-heading" : "border-line bg-surface text-heading enabled:hover:border-mark enabled:hover:bg-highlight"}`}>
                {filter.icon}
                {filter.label}
              </button>
            ))}
          </div>
          <div className={`transition-opacity ${pending ? "opacity-55" : ""}`} aria-busy={pending}>
            {shops.length > 0 ? (
              <ul className={SHOP_GRID}>
                {shops.map((shop, index) => (
                  <li key={shop.slug}>
                    <ShopListCard shop={shop} preload={index < 4} />
                  </li>
                ))}
              </ul>
            ) : (
              <Message title={t(narrowed ? "shops.noneTitle" : "shops.emptyTitle")} body={narrowed || everywhere ? t("shops.noneBody") : t("shops.emptyBody", { city: cityName })}>
                {narrowed && (
                  <button type="button" onClick={clear} className={SECONDARY}>
                    {t("explore.clearAll")}
                  </button>
                )}
                {!everywhere && (
                  <button type="button" onClick={() => go(withParam(params, { all: "1" }))} className={SECONDARY}>
                    {t("explore.allCities")}
                  </button>
                )}
              </Message>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const PHOTOS = 4;

function ShopListCard({ shop, preload }: { shop: ShopListing; preload: boolean }) {
  const { t, href, locale } = useMarket();
  const products = t(shop.productCount === 1 ? "explore.resultsOne" : "explore.resultsMany", { count: shop.productCount });
  return (
    <ReadyLink href={href(`/shops/${shop.slug}`)} className={`${CARD} flex h-full flex-col gap-3.5 p-4 hover:border-mark/40`}>
      <span className="flex items-center gap-3">
        <ShopLogo name={shop.name} path={shop.logoPath} size={52} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[16px] font-semibold text-heading">
            <bdi className="truncate">{shop.name}</bdi>
            {shop.verified && (
              <span role="img" aria-label={t("shop.verified")} className="shrink-0 text-mark">
                <VerifiedIcon size={16} />
              </span>
            )}
            {shop.deals && (
              <span className="ms-auto flex shrink-0 items-center gap-1 ps-2 text-[13.5px]">
                <DealFlame size={16} />
                {t("explore.deals")}
              </span>
            )}
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[13.5px] text-foreground-muted">
            {shop.ratingAvg !== null && (
              <span className="flex shrink-0 items-center gap-1 font-semibold text-foreground">
                <RatingStar size={12} /> {(shop.ratingAvg / 100).toFixed(1)}
              </span>
            )}
            <span className="truncate">{[shop.city && pickLocalized(shop.city, locale), products].filter(Boolean).join(" · ")}</span>
          </span>
        </span>
      </span>
      {shop.products.length > 0 && (
        <span className="grid grid-cols-4 gap-2">
          {shop.products.slice(0, PHOTOS).map((product) => (
            <span key={product.slug} className="block aspect-square overflow-hidden rounded-lg">
              <ProductImage path={product.imagePath} icon={product.icon} sizes="120px" preload={preload} />
            </span>
          ))}
        </span>
      )}
    </ReadyLink>
  );
}
