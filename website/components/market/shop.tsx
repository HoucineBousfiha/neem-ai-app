import { formatMad, pickLocalized, telUrl, whatsappUrl } from "@neem/marketplace";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";

import { JsonLd } from "@/components/blog/json-ld";
import { ChatIcon, MapPinIcon, PhoneIcon, ReturnIcon, TruckIcon, VerifiedIcon } from "@/components/icons";
import { listCategories, listCities, readShop, showsOldCopy } from "@/lib/data/marketplace";
import { localeHref, type Locale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/i18n/metadata";
import { imageKitUrl } from "@/lib/imagekit";
import { parseArea } from "@neem/shared/marketplace/area";
import { areaNames } from "@/lib/market/area-names";
import { currentArea } from "@/lib/market/city";
import { marketStrings } from "@/lib/market/strings";
import { translators } from "@/lib/market/t";
import { site } from "@/lib/site";

import { ChangeCity } from "./change-city";
import { FollowButton } from "./follow-button";
import { LivePage } from "./live";
import { MessageShop } from "./message-shop";
import { NoteVisit } from "./note-visit";
import { CARD, PAGE, RatingStar, SECONDARY, ShopLogo } from "./parts";
import { ReportButton } from "./report";
import { ShopCities } from "./shop-cities";
import { ShopProducts } from "./shop-products";

export async function shopMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const [shop, strings] = await Promise.all([readShop(slug), marketStrings(locale)]);
  if (!shop) return { robots: { index: false } };
  const image = shop.coverPath ?? shop.logoPath;
  return pageMetadata(locale, `/shops/${shop.slug}`, {
    title: shop.name,
    description: pickLocalized(shop.bio, locale) || translators(strings).web("shopDescription", { shop: shop.name }),
    ...(image && { openGraph: { images: [{ url: imageKitUrl(image, { width: 1200 }), alt: shop.name }] } }),
  });
}

/** A shop's public page: who it is, how to reach it, where it delivers, what it sells. */
export async function ShopPage({ locale, slug }: { locale: Locale; slug: string }) {
  const [shop, strings, categories, cities, area] = await Promise.all([readShop(slug), marketStrings(locale), listCategories(locale), listCities(locale), currentArea()]);
  if (!shop) notFound();
  const { t } = translators(strings);
  const bio = pickLocalized(shop.bio, locale);
  const buyer = parseArea(area);
  const { cityName } = areaNames(t, cities, buyer);
  const here = shop.zones.find((zone) => zone.cityId === buyer.city);
  const zones = shop.zones.map((zone) => zone.cityId);
  // Not delivered here: its cards say where they go, in place of the cart.
  const products = here ? shop.products : shop.products.map((product) => ({ ...product, cities: zones }));
  const eta = (days: number | null) => (days ? (days <= 1 ? t("product.etaOne") : t("product.etaMany", { count: days })) : null);
  const termsIn = (zone: { fee: number; etaDays: number | null }, name: string) =>
    [zone.fee === 0 ? t("product.deliveryFree", { city: name }) : t("product.deliveryFee", { city: name, fee: formatMad(zone.fee, locale) }), eta(zone.etaDays)].filter(Boolean).join(" · ");
  return (
    <div className={PAGE}>
      <NoteVisit kind="shops" slug={shop.slug} />
      <LivePage keys={[`storefront:${shop.slug}`]} old={showsOldCopy()} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Store",
          name: shop.name,
          url: `${site.url}${localeHref(locale, `/shops/${shop.slug}`)}`,
          ...(bio && { description: bio }),
          ...(shop.logoPath && { image: imageKitUrl(shop.logoPath, { width: 600 }) }),
          ...(shop.phone && { telephone: shop.phone }),
          ...(shop.city && { address: { "@type": "PostalAddress", addressLocality: pickLocalized(shop.city, locale), addressCountry: "MA" } }),
          ...(shop.ratingAvg !== null && { aggregateRating: { "@type": "AggregateRating", ratingValue: (shop.ratingAvg / 100).toFixed(1), reviewCount: shop.ratingCount } }),
        }}
      />
      <section className={`${CARD} overflow-hidden`}>
        {shop.coverPath && (
          <div className="relative h-32 sm:h-48">
            <Image src={shop.coverPath} alt="" fill sizes="(min-width: 1400px) 1400px, 100vw" className="object-cover" />
          </div>
        )}
        <div className="flex flex-col gap-4 p-4 sm:p-5 md:flex-row md:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <ShopLogo name={shop.name} path={shop.logoPath} size={68} />
            <div className="min-w-0">
              <h1 className="flex items-center gap-2 text-[22px] leading-tight font-semibold text-heading sm:text-[28px]">
                {shop.name}
                {shop.verified && (
                  <span role="img" aria-label={t("shop.verified")} className="shrink-0 text-mark">
                    <VerifiedIcon size={20} />
                  </span>
                )}
              </h1>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-foreground-muted">
                {shop.city && (
                  <span className="flex items-center gap-1">
                    <MapPinIcon size={15} />
                    {pickLocalized(shop.city, locale)}
                  </span>
                )}
                {shop.ratingAvg !== null ? (
                  <span className="flex items-center gap-1">
                    <RatingStar />
                    <span className="font-semibold text-heading">{(shop.ratingAvg / 100).toFixed(1)}</span>
                    {shop.ratingCount === 1 ? t("shopPage.reviewsOne") : t("shopPage.reviewsMany", { count: shop.ratingCount })}
                  </span>
                ) : (
                  t("shopPage.noReviews")
                )}
                <ReportButton target={{ kind: "shop", subject: shop.slug, label: shop.name }} className="-my-2.5" />
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <FollowButton shop={{ slug: shop.slug, name: shop.name, logoPath: shop.logoPath }} />
            <MessageShop shop={{ slug: shop.slug, name: shop.name, logoPath: shop.logoPath }} className="min-w-0 flex-1 px-3 sm:px-5" />
              {shop.phone && (
                <a href={telUrl(shop.phone)} aria-label={t("shopPage.callShop", { shop: shop.name })} className={`${SECONDARY} min-w-0 flex-1 px-3 [&>svg]:shrink-0 sm:px-5`}>
                  <PhoneIcon size={17} /> {t("shopPage.call")}
                </a>
              )}
              {shop.whatsapp && (
                <a href={whatsappUrl(shop.whatsapp)} target="_blank" rel="noopener noreferrer" aria-label={t("shopPage.whatsappShop", { shop: shop.name })} className={`${SECONDARY} min-w-0 flex-1 px-3 [&>svg]:shrink-0 sm:px-5`}>
                  <ChatIcon size={17} /> {t("shopPage.whatsapp")}
                </a>
              )}
          </div>
        </div>
        {bio && (
          <p dir="auto" className="max-w-[760px] px-4 pb-4 text-[14.5px] leading-relaxed whitespace-pre-line text-foreground sm:px-5">
            {bio}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-8 gap-y-1 border-t border-line px-4 py-2.5 text-[14px] text-foreground sm:px-5">
          <div className="flex items-start gap-2.5">
            <TruckIcon size={19} className="mt-2.5 shrink-0 text-mark" />
            <div className="flex flex-wrap items-center gap-x-4">
              <p className="py-2">
                {here ? termsIn(here, cityName) : t("product.noDelivery", { city: cityName })}
                {here && here.freeOver !== null && here.fee > 0 && <span className="text-foreground-muted"> · {t("shopPage.freeOverLine", { amount: formatMad(here.freeOver, locale) })}</span>}
              </p>
              <ChangeCity among={zones} />
              {shop.zones.length > 1 && (
                <ShopCities
                  label={t("shopPage.zonesMany", { count: shop.zones.length })}
                  zones={shop.zones.map((zone) => ({ id: zone.cityId, name: pickLocalized(zone.names, locale), terms: [zone.fee === 0 ? t("product.deliveryFreeShort") : formatMad(zone.fee, locale), eta(zone.etaDays)].filter(Boolean).join(" · ") }))}
                />
              )}
            </div>
          </div>
          <p className="flex items-center gap-2.5 py-2">
            <ReturnIcon size={19} className="shrink-0 text-mark" />
            {t("home.trust.returns")}
          </p>
        </div>
      </section>
      <ShopProducts products={products} categories={categories.filter((category) => shop.products.some((product) => product.categoryId === category.id))} />
    </div>
  );
}
