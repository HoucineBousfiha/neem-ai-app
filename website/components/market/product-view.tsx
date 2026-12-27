"use client";

import { awaySeller, citiesSelling, firstSize, sellersOf } from "@neem/lib/marketplace/offer-choice";
import type { ProductDetail, ProductOffer } from "@neem/lib/server/marketplace/catalog";
import type { ProductReviews } from "@neem/lib/server/marketplace/product-reviews";
import { formatMad, MAX_QUANTITY_PER_LINE, pickLocalized } from "@neem/marketplace";
import Link from "next/link";
import { useState } from "react";

import { TruckIcon, VerifiedIcon } from "@/components/icons";
import { addToCart, setCartQuantity, useCartQuantity } from "@/lib/market/cart-store";
import { wholeDay } from "@/lib/whole-day";

import { useMarket } from "./context";
import { DeliverThere } from "./deliver-there";
import { Heart } from "./heart";
import { useFollowScroll } from "./follow-scroll";
import { Gallery } from "./gallery";
import { MessageShop } from "./message-shop";
import { CARD, PRIMARY, RatingStar, ShopLogo, TEXT_LINK } from "./parts";
import { Quantity } from "./quantity";
import { ReportButton } from "./report";
import { Reviews } from "./reviews";
import { SectionTabs } from "./section-tabs";
import { SimulateInApp } from "./simulate-in-app";
import { SizeChips } from "./size-chips";
import { TrustStrip } from "./trust-strip";

const SHOPS_SHOWN = 4;

/** The product: photos, the buying box (size, shop, cart), the shops, the details, the reviews. */
export function ProductView({ product, reviews, similar }: { product: ProductDetail; reviews: ProductReviews; similar: boolean }) {
  const { t, locale, href, cityName, deliversTo, chooseDelivery, notify, web, concern } = useMarket();
  const [size, setSize] = useState(() => firstSize(product));
  const [shopSlug, setShopSlug] = useState<string | null>(null);
  const [allShops, setAllShops] = useState(false);
  const [allInci, setAllInci] = useState(false);
  const side = useFollowScroll<HTMLDivElement>();

  const sellers = size ? sellersOf(product, size) : [];
  // The shop picked, while it sells this size here; else the cheapest.
  const chosen = sellers.find((offer) => offer.shop.slug === shopSlug) ?? sellers[0];
  // Nobody delivers it here: its price still shows, with the cities it goes to.
  const away = size ? awaySeller(product, size) : null;
  const awayCities = away ? citiesSelling(product, size!) : [];
  const seller = chosen ?? away ?? undefined;
  const line = seller?.variants.find((variant) => variant.variantId === size);
  const inCart = useCartQuantity(line?.offerVariantId);
  const discount = line?.compareAtPrice ? Math.round((1 - line.price / line.compareAtPrice) * 100) : 0;
  const add = () => {
    if (!line || !chosen) return;
    addToCart(line.offerVariantId);
    notify({ id: "cart", tone: "good", title: web("addedToCart"), action: { label: t("quickAdd.viewCart"), href: href("/cart") } });
  };
  const buy = awayCities.length > 0 ? (
    <DeliverThere cities={awayCities} />
  ) : !line || !chosen ? (
    <button type="button" disabled className={`${PRIMARY} w-full`}>
      {t("product.outOfStock")}
    </button>
  ) : inCart > 0 ? (
    <div className="flex w-full items-center gap-3">
      <Quantity value={inCart} min={0} max={MAX_QUANTITY_PER_LINE} name={product.name} onChange={(quantity) => setCartQuantity(line.offerVariantId, quantity)} />
      <Link href={href("/cart")} className={`${PRIMARY} flex-1`}>
        {t("quickAdd.viewCart")}
      </Link>
    </div>
  ) : (
    <button type="button" onClick={add} className={`${PRIMARY} w-full`}>
      {t("product.addToCart")}
    </button>
  );

  const eta = (days: number | null) => (days ? (days <= 1 ? t("product.etaOne") : t("product.etaMany", { count: days })) : null);
  const delivery = (offer: ProductOffer) =>
    !offer.delivery || !offer.delivery.delivers
      ? t("product.noDelivery", { city: cityName })
      : [offer.delivery.fee === 0 ? t("product.deliveryFree", { city: cityName }) : t("product.deliveryFee", { city: cityName, fee: formatMad(offer.delivery.fee, locale) }), eta(offer.delivery.etaDays)].filter(Boolean).join(" · ");
  // In the shops' list the city goes unsaid: the time beside the shop, the fee under its price.
  const fee = (offer: ProductOffer) => (!offer.delivery?.delivers ? null : offer.delivery.fee === 0 ? t("checkout.deliveryFree") : t("checkout.deliveryFee", { fee: formatMad(offer.delivery.fee, locale) }));
  // Shops with this size first, as they are priced; then the rest.
  const shops = [...sellers, ...product.offers.filter((offer) => !sellers.includes(offer))];
  const description = pickLocalized(product.description, locale);
  const benefits = product.benefits.map((benefit) => pickLocalized(benefit, locale)).filter(Boolean);
  const usage = product.usage ? pickLocalized(product.usage.text, locale) : "";
  const inci = product.ingredients?.inci ?? [];
  const block = `${CARD} scroll-mt-[calc(var(--bar)+64px)] p-5`;
  const heading = "text-[18px] font-semibold text-heading";

  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_320px] lg:grid-cols-[minmax(0,1.36fr)_minmax(380px,1fr)] lg:gap-8">
      <div className="relative min-w-0">
        <Gallery images={product.images} name={product.name} icon={product.category.icon} />
        <Heart product={{ slug: product.slug, name: product.name, imagePath: product.images[0]?.path ?? null, icon: product.category.icon, simulatable: product.simulatable }} large className="absolute end-0 top-0 z-10 border border-line bg-surface sm:end-3 sm:top-3" />
      </div>

      <div className="md:col-start-2 md:row-span-2">
        <div ref={side} className="space-y-5 md:sticky md:top-[calc(var(--bar)+16px)]">
          <section className={block}>
            <div className="flex items-center justify-between gap-3">
              <Link href={`${href("/explore")}?brand=${product.brand.slug}`} className={`text-[14px] ${TEXT_LINK}`}>
                {product.brand.name}
              </Link>
              <ReportButton target={{ kind: "product", subject: product.slug, label: product.name }} className="-my-2" />
            </div>
            <h1 className="mt-1 text-[22px] leading-snug font-semibold text-heading lg:text-[26px] rtl:text-right" dir="auto">
              {product.name}
            </h1>
            {reviews.ratingAvg !== null && (
              <a href="#reviews" className="mt-2 inline-flex items-center gap-1.5 text-[14px] text-foreground-muted hover:text-heading">
                <RatingStar size={15} />
                <span className="font-semibold text-heading">{(reviews.ratingAvg / 100).toFixed(1)}</span>
                {t("reviews.count", { count: reviews.count })}
              </a>
            )}

            {line && (
              <p className="mt-4 flex flex-wrap items-baseline gap-x-2.5">
                <span className="text-[28px] font-semibold text-heading">{formatMad(line.price, locale)}</span>
                {line.compareAtPrice && (
                  <>
                    <s className="text-[15px] text-foreground-muted">{formatMad(line.compareAtPrice, locale)}</s>
                    <span dir="ltr" className="rounded-md bg-[var(--neem-alert-error)] px-1.5 py-0.5 text-[12px] font-semibold text-white">−{discount}%</span>
                  </>
                )}
              </p>
            )}
            {line?.promoUntil && <p className="mt-0.5 text-[14px] font-medium text-foreground-muted">{t("product.priceUntil", { day: wholeDay(line.promoUntil, locale) })}</p>}
            {seller && (
              <p className="mt-1 text-[14px] text-foreground-muted">
                {sellers.length > 1 && seller === sellers[0] ? t("product.compareShops", { count: sellers.length }) : null}
                {sellers.length > 1 && seller === sellers[0] ? " · " : null}
                {seller.shop.name}
              </p>
            )}

            <h2 className="mt-5 mb-2.5 text-[14px] font-semibold text-heading">{t("product.size")}</h2>
            <SizeChips product={product} value={size} onPick={setSize} />

            <div className="mt-5 flex items-start gap-3 border-t border-line pt-4 text-[14px]">
              <TruckIcon size={20} className="mt-px shrink-0 text-mark" />
              <p className="flex-1 text-foreground">
                {chosen ? delivery(chosen) : away ? `${t("product.notHere", { city: cityName })} · ${deliversTo(awayCities)}` : t("product.outOfStock")}
              </p>
              <button type="button" onClick={() => chooseDelivery(away ? awayCities : undefined)} className={TEXT_LINK}>
                {t("product.changeCity")}
              </button>
            </div>
            <div className="mt-5 hidden md:block">{buy}</div>
            {seller && (
              <MessageShop
                shop={{ slug: seller.shop.slug, name: seller.shop.name, logoPath: seller.shop.logoPath }}
                about={{ kind: "product", slug: product.slug, name: `${product.brand.name} ${product.name}`, imagePath: product.images[0]?.path ?? null, icon: product.category.icon }}
                label="askShop"
                className="mt-3 w-full"
              />
            )}
            <TrustStrip t={t} className="mt-4 gap-x-4 text-[12.5px]" />
          </section>
          {product.tryCode && <SimulateInApp product={product} code={product.tryCode} />}
        </div>
      </div>

      <div className="min-w-0 space-y-5 md:col-start-1">
        <SectionTabs
          sections={[
            { id: "shops", label: t("product.tabs.shops") },
            { id: "details", label: t("product.tabs.details") },
            { id: "reviews", label: t("product.tabs.reviews") },
            ...(similar ? [{ id: "similar", label: t("product.tabs.similar") }] : []),
          ]}
        />
        <section id="shops" className={block} aria-labelledby="shops-title">
          <h2 id="shops-title" className={heading}>
            {product.offers.length === 1 ? t("product.soldByOne") : t("product.soldByMany", { count: product.offers.length })}
          </h2>
          <ul className="mt-2 divide-y divide-line">
            {(allShops ? shops : shops.slice(0, SHOPS_SHOWN)).map((offer) => {
              const price = offer.variants.find((variant) => variant.variantId === size);
              const sells = sellers.includes(offer);
              const on = offer === seller;
              const note = pickLocalized(offer.note, locale);
              return (
                <li key={offer.shop.slug} className="flex items-start gap-3 py-4 last:pb-0">
                  <ShopLogo name={offer.shop.name} path={offer.shop.logoPath} size={44} />
                  <div className="min-w-0 flex-1 text-[13.5px] text-foreground-muted">
                    <Link href={href(`/shops/${offer.shop.slug}`)} className="inline-flex max-w-full items-center gap-1.5 text-[15px] font-semibold text-heading hover:underline">
                      <span className="truncate">{offer.shop.name}</span>
                      {offer.shop.verified && (
                        <span role="img" aria-label={t("shop.verified")} className="shrink-0 text-mark">
                          <VerifiedIcon size={16} />
                        </span>
                      )}
                    </Link>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      {offer.shop.ratingAvg !== null && (
                        <span className="inline-flex items-center gap-1 font-medium text-foreground">
                          <RatingStar size={12} />
                          {(offer.shop.ratingAvg / 100).toFixed(1)}
                        </span>
                      )}
                      <span>{offer.delivery?.delivers ? eta(offer.delivery.etaDays) : `${t("product.noDelivery", { city: cityName })} · ${deliversTo(offer.cities)}`}</span>
                    </p>
                    {note && <p className="mt-1 text-foreground">{note}</p>}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <span className={`text-[15px] font-semibold ${sells ? "text-heading" : "text-foreground-muted"}`}>
                      {!price ? t("product.notThisSize") : !price.inStock ? t("product.outOfStock") : formatMad(price.price, locale)}
                    </span>
                    {sells && fee(offer) && <span className="-mt-1.5 text-[13px] text-foreground-muted">{fee(offer)}</span>}
                    {sells && sellers.length > 1 && (
                      <button
                        type="button"
                        aria-pressed={on}
                        aria-label={t("product.chooseShop", { shop: offer.shop.name })}
                        onClick={() => setShopSlug(offer.shop.slug)}
                        className={`min-h-9 rounded-full border-[1.5px] px-3.5 text-[13px] font-semibold ${on ? "border-mark bg-highlight text-heading" : "border-line text-mark hover:border-mark/60 hover:bg-surface-muted"}`}>
                        {on ? t("product.selected") : t("product.chooseShop", { shop: "" }).trim()}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {shops.length > SHOPS_SHOWN && !allShops && (
            <button type="button" onClick={() => setAllShops(true)} className={`h-11 text-[14px] ${TEXT_LINK}`}>
              {t("product.allShops", { count: shops.length })}
            </button>
          )}
        </section>

        <section id="details" className={block} aria-labelledby="details-title">
          <h2 id="details-title" className={heading}>
            {t("product.details")}
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed whitespace-pre-line text-foreground">{description || web("noDescription")}</p>
          {benefits.length > 0 && (
            <Detail title={t("product.benefits")}>
              <ul className="list-disc space-y-1 ps-5">
                {benefits.map((benefit) => (
                  <li key={benefit}>{benefit}</li>
                ))}
              </ul>
            </Detail>
          )}
          {product.concerns.length > 0 && (
            <Detail title={t("product.concerns")}>
              <ul className="flex flex-wrap gap-2">
                {product.concerns.map((id) => (
                  <li key={id}>
                    <Link href={`${href("/explore")}?concern=${id}`} className="flex min-h-9 items-center rounded-full border border-transparent bg-highlight px-3.5 text-[13.5px] font-medium text-heading hover:border-mark">
                      {concern(id)}
                    </Link>
                  </li>
                ))}
              </ul>
            </Detail>
          )}
          <Detail title={t("product.ingredients")} source={product.ingredients ? sourceOf(product.ingredients.source, t) : undefined}>
            {inci.length > 0 ? (
              <>
                {/* INCI names are Latin in every language. */}
                <p dir="ltr" className="text-start">
                  {(allInci ? inci : inci.slice(0, 12)).join(", ")}
                </p>
                {inci.length > 12 && (
                  <button type="button" aria-expanded={allInci} onClick={() => setAllInci((on) => !on)} className={`h-11 text-[14px] ${TEXT_LINK}`}>
                    {allInci ? t("product.showLess") : t("product.showAll", { count: inci.length })}
                  </button>
                )}
              </>
            ) : (
              <p className="text-foreground-muted">{t("product.ingredientsMissing")}</p>
            )}
          </Detail>
          {usage && (
            <Detail title={t("product.usage")} source={sourceOf(product.usage!.source, t)}>
              <p className="whitespace-pre-line">{usage}</p>
            </Detail>
          )}
        </section>

        <Reviews slug={product.slug} first={reviews} />
      </div>

      {/* On a phone, the price and the button stay in reach. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] md:hidden">
        <div className="mx-auto flex max-w-[640px] items-center gap-4">
          {line && (away || inCart === 0) && (
            <p className="min-w-0 shrink-0 text-[17px] leading-tight font-semibold text-heading">
              {formatMad(line.price, locale)}
              <span className="block max-w-[130px] truncate text-[12.5px] font-normal text-foreground-muted">{seller?.shop.name}</span>
            </p>
          )}
          <div className="flex-1">{buy}</div>
        </div>
      </div>
    </div>
  );
}

const SOURCES: Record<string, string> = { label: "product.sourceLabel", brand: "product.sourceBrand", seller: "product.sourceSeller", admin: "product.sourceAdmin" };
const sourceOf = (source: string, t: (path: string) => string) => (SOURCES[source] ? t(SOURCES[source]) : undefined);

function Detail({ title, source, children }: { title: string; source?: string; children: React.ReactNode }) {
  return (
    <div className="mt-5 border-t border-line pt-5 text-[14.5px] leading-relaxed text-foreground">
      <h3 className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 text-[15px] font-semibold text-heading">
        {title}
        {source && <span className="text-[12.5px] font-normal text-foreground-muted">{source}</span>}
      </h3>
      {children}
    </div>
  );
}
