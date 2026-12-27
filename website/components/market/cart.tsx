"use client";

import type { ListingCard } from "@neem/lib/server/marketplace/catalog";
import { formatMad, type LocalShop } from "@neem/marketplace";
import Link from "next/link";
import { useEffect, useState } from "react";

import { asGuest, marketFetch } from "@/lib/market/api";
import { addToCart, setCartQuantity, useCartLines, useMounted, usePricedCart } from "@/lib/market/cart-store";

import { useMarket } from "./context";
import { CARD, Message, PRIMARY, ShopLogo, Skeleton, TEXT_LINK, Thumb, TITLE } from "./parts";
import { ProductRail } from "./product-card";
import { Quantity } from "./quantity";

/** The cart: one group per shop, its delivery, then what to pay and Checkout. */
export function CartPage({ more }: { more?: React.ReactNode }) {
  const { t, web, href, city, cityName, chooseDelivery, locale } = useMarket();
  const mounted = useMounted();
  const priced = usePricedCart(city);
  const suggested = useSuggestions(city);
  if (!mounted || priced.status === "loading") return <CartSkeleton />;
  if (priced.status === "empty")
    return (
      <>
        <Message title={t("cart.emptyTitle")} body={t("cart.emptyBody")}>
          <Link href={href("/explore")} className={PRIMARY}>
            {t("cart.explore")}
          </Link>
        </Message>
        {more}
      </>
    );
  if (priced.status === "error")
    return (
      <Message title={t("cart.loadFailed")}>
        <button type="button" onClick={priced.retry} className={PRIMARY}>
          {web("retry")}
        </button>
      </Message>
    );
  const { cart } = priced;
  return (
    <>
      <h1 className={TITLE}>{t("cart.title")}</h1>
      <p className="mt-1 text-[14px] text-foreground-muted">
        {t(cart.itemCount === 1 ? "cart.itemsOne" : "cart.itemsMany", { count: cart.itemCount })} ·{" "}
        <button type="button" onClick={() => chooseDelivery()} className={TEXT_LINK}>
          {t("cart.deliveringTo", { city: cityName })}
        </button>
      </p>
      <div className="mt-5 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-8">
        <div className="space-y-4">
          {cart.shops.map((shop) => (
            <ShopGroup key={shop.shop.slug} group={shop} only={cart.shops.length === 1} />
          ))}
          {cart.pending > 0 && <Skeleton className="h-28 rounded-xl" />}
        </div>
        <aside className={`${CARD} mt-4 p-5 lg:sticky lg:top-[calc(var(--bar)+16px)] lg:mt-0`}>
          <h2 className="text-[17px] font-semibold text-heading">{t("cart.summary")}</h2>
          <Totals subtotal={cart.subtotal} delivery={cart.deliveryTotal} total={cart.grandTotal} />
          <p className="mt-3 text-[13px] leading-relaxed text-foreground-muted">{t("cart.ordersNote")}</p>
          {!cart.orderable && cart.pending === 0 && <p className="mt-3 text-[14px] font-medium text-danger">{t("cart.fixFirst")}</p>}
          {cart.orderable ? (
            <Link href={href("/checkout")} className={`${PRIMARY} mt-4 w-full max-md:hidden`}>
              {t("cart.checkout")}
            </Link>
          ) : (
            <button type="button" disabled className={`${PRIMARY} mt-4 w-full max-md:hidden`}>
              {t("cart.checkout")}
            </button>
          )}
        </aside>
      </div>
      <Suggestions products={suggested} more={more} />
      {/* On a phone the total and Checkout stay in reach, above the tab bar. */}
      <div className="h-16 md:hidden" />
      <div className="fixed inset-x-0 bottom-[var(--tabs)] z-20 border-t border-line bg-surface px-4 py-2.5 md:hidden">
        <div className="flex items-center gap-4">
          <p className="min-w-0 flex-1 text-[12.5px] text-foreground-muted">
            {t("cart.total")}
            <span className="block text-[17px] leading-tight font-semibold text-heading">{formatMad(cart.grandTotal, locale)}</span>
          </p>
          {cart.orderable ? (
            <Link href={href("/checkout")} className={`${PRIMARY} flex-1`}>
              {t("cart.checkout")}
            </Link>
          ) : (
            <button type="button" disabled className={`${PRIMARY} flex-1`}>
              {t("cart.checkout")}
            </button>
          )}
        </div>
      </div>
    </>
  );
}

export function Totals({ subtotal, delivery, total }: { subtotal: number; delivery: number; total: number }) {
  const { t, locale } = useMarket();
  return (
    <dl className="mt-3 space-y-2 text-[14.5px] text-foreground [&>div]:flex [&>div]:justify-between [&>div]:gap-4">
      <div>
        <dt>{t("cart.subtotal")}</dt>
        <dd>{formatMad(subtotal, locale)}</dd>
      </div>
      <div>
        <dt>{t("cart.delivery")}</dt>
        <dd>{delivery === 0 ? t("product.deliveryFreeShort") : formatMad(delivery, locale)}</dd>
      </div>
      <div className="border-t border-line pt-3 text-[17px] font-semibold text-heading">
        <dt>{t("cart.total")}</dt>
        <dd>{formatMad(total, locale)}</dd>
      </div>
    </dl>
  );
}

function ShopGroup({ group, only }: { group: LocalShop; only: boolean }) {
  const { t, locale, href, cityName, notify } = useMarket();
  const { shop, delivery } = group;
  const eta = delivery.delivers && delivery.etaDays ? (delivery.etaDays <= 1 ? t("product.etaOne") : t("product.etaMany", { count: delivery.etaDays })) : null;
  const missing = delivery.delivers && delivery.freeOver !== null && delivery.fee > 0 ? delivery.freeOver - group.subtotal : 0;
  const change = (id: string, quantity: number, before: number) => {
    setCartQuantity(id, quantity);
    if (quantity === 0) notify({ id: `removed:${id}`, tone: "info", title: t("cart.removed"), action: { label: t("cart.undo"), run: () => addToCart(id, before) } });
  };
  return (
    <section className={CARD} aria-label={shop.name}>
      <Link href={href(`/shops/${shop.slug}`)} className="flex items-center gap-3 border-b border-line px-4 py-3.5 sm:px-5 text-[15px] font-semibold text-heading hover:underline">
        <ShopLogo name={shop.name} path={shop.logoPath} size={32} />
        {shop.name}
      </Link>
      <ul className="divide-y divide-line px-4 sm:px-5">
        {group.lines.map((line) => (
          <li key={line.offerVariantId} className="flex gap-3 py-4 sm:gap-4">
            <Link href={href(`/products/${line.product.slug}`)} tabIndex={-1} aria-hidden="true" className={`max-[359px]:[&>span]:size-14! ${line.problem === "unavailable" ? "opacity-50" : ""}`}>
              <Thumb path={line.product.imagePath} icon={line.product.icon} size={80} />
            </Link>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3 max-[359px]:flex-col max-[359px]:gap-1">
                <div className="min-w-0">
                  <Link href={href(`/products/${line.product.slug}`)} dir="auto" className="block text-[15px] font-medium text-heading hover:underline rtl:text-right">
                    {line.product.name}
                  </Link>
                  <p className="text-[13px] text-foreground-muted">
                    {line.product.brand} · <bdi>{line.variantLabel}</bdi>
                  </p>
                </div>
                <p className="shrink-0 text-end max-[359px]:text-start">
                  <span className="block text-[15.5px] font-semibold text-heading">{formatMad(line.lineTotal, locale)}</span>
                  {line.quantity > 1 && <span className="text-[12.5px] text-foreground-muted">{t("cart.each", { price: formatMad(line.unitPrice, locale) })}</span>}
                </p>
              </div>
              {line.problem && (
                <p className="mt-1 text-[13.5px] font-medium text-danger">
                  {line.problem === "unavailable" ? t("cart.unavailable") : line.problem === "out_of_stock" ? t("cart.outOfStock") : t("cart.onlyLeft", { count: line.available })}
                </p>
              )}
              <div className="mt-2.5 flex items-center gap-3">
                  {line.problem !== "unavailable" && line.problem !== "out_of_stock" && (
                    <Quantity value={line.quantity} min={0} max={line.max} name={line.product.name} onChange={(quantity) => change(line.offerVariantId, quantity, line.quantity)} />
                  )}
                  <button type="button" onClick={() => change(line.offerVariantId, 0, line.quantity)} aria-label={`${t("cart.remove")}: ${line.product.name}`} className="h-11 text-[13.5px] font-medium text-foreground-muted underline-offset-2 hover:text-heading hover:underline">
                    {t("cart.remove")}
                  </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className="border-t border-line px-4 py-3.5 sm:px-5 text-[14px]">
        {delivery.delivers ? (
          <>
            <p className="flex justify-between gap-4 text-foreground">
              <span>{eta ? t("cart.deliveryEta", { eta }) : t("cart.delivery")}</span>
              <span>{delivery.fee === 0 ? t("product.deliveryFreeShort") : formatMad(delivery.fee, locale)}</span>
            </p>
            {missing > 0 && (
              <div className="mt-2.5">
                <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
                  <div className="h-full rounded-full bg-mark" style={{ width: `${(group.subtotal / (group.subtotal + missing)) * 100}%` }} />
                </div>
                <p className="mt-1.5 text-[13.5px] text-mark">{t("cart.freeNudge", { amount: formatMad(missing, locale) })}</p>
              </div>
            )}
            {delivery.free && delivery.baseFee > 0 && <p className="mt-1 text-[13px] text-mark">{t("cart.freeReached")}</p>}
          </>
        ) : (
          <p className="font-medium text-danger">{t("product.noDelivery", { city: cityName })}</p>
        )}
        {/* With one shop, the summary beside it says the same. */}
        {!only && (
          <p className="mt-2 flex justify-between gap-4 font-semibold text-heading">
            <span>{t("cart.shopTotal")}</span>
            <span>{formatMad(group.total, locale)}</span>
          </p>
        )}
      </div>
    </section>
  );
}

/** What goes with this cart, asked for with its prices; null until it is known. */
function useSuggestions(city: string) {
  const lines = useCartLines();
  const [products, setProducts] = useState<ListingCard[] | null>(null);
  // For what is in the cart, not for each change of a quantity.
  const contents = lines.map((line) => line.offerVariantId).join(",");
  useEffect(() => {
    if (!contents) return;
    let stopped = false;
    marketFetch<{ products: ListingCard[] }>("marketplace/cart/suggestions", asGuest, { method: "POST", json: { lines: contents.split(",").map((offerVariantId) => ({ offerVariantId, quantity: 1 })), city } })
      .then((answer) => !stopped && setProducts(answer.products))
      .catch(() => !stopped && setProducts([]));
    return () => {
      stopped = true;
    };
  }, [contents, city]);
  return products;
}

/** Other products when there is nothing to suggest. */
function Suggestions({ products, more }: { products: ListingCard[] | null; more: React.ReactNode }) {
  const { t } = useMarket();
  if (products === null) return null;
  if (products.length === 0) return more;
  return (
    <section className="mt-12">
      <h2 className="mb-3.5 text-[20px] font-semibold text-heading sm:text-[22px]">{t("cart.recommended")}</h2>
      <ProductRail products={products} />
    </section>
  );
}

export function CartSkeleton() {
  return (
    <div>
      <Skeleton className="h-9 w-40" />
      <div className="mt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
        <Skeleton className="h-60 rounded-xl" />
        <Skeleton className="mt-4 h-60 rounded-xl lg:mt-0" />
      </div>
    </div>
  );
}
