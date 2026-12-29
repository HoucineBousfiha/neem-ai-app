import type { ProductDetail } from "@neem/lib/server/marketplace/catalog";
import type { ProductReviews } from "@neem/lib/server/marketplace/product-reviews";
import { formatMad, pickLocalized } from "@neem/marketplace";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { JsonLd } from "@/components/blog/json-ld";
import { readProduct, readReviews, showsOldCopy } from "@/lib/data/marketplace";
import { localeHref, type Locale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/i18n/metadata";
import { imageKitUrl } from "@/lib/imagekit";
import { currentArea } from "@/lib/market/city";
import { marketStrings } from "@/lib/market/strings";
import { translators } from "@/lib/market/t";
import { site } from "@/lib/site";

import { Section } from "./home";
import { LivePage } from "./live";
import { NoteVisit } from "./note-visit";
import { PAGE } from "./parts";
import { ProductRail } from "./product-card";
import { ProductView } from "./product-view";

const inStock = (product: ProductDetail) => product.offers.flatMap((offer) => offer.variants.filter((variant) => variant.inStock).map((variant) => variant.price));

export async function productMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const [product, strings] = await Promise.all([readProduct(slug, await currentArea()), marketStrings(locale)]);
  if (!product) return { robots: { index: false } };
  const { web } = translators(strings);
  const prices = inStock(product);
  const image = product.images[0]?.path;
  const names = { name: product.name, brand: product.brand.name };
  return pageMetadata(locale, `/products/${product.slug}`, {
    title: `${product.name}, ${product.brand.name}`,
    description:
      prices.length > 0
        ? web("productDescription", { ...names, price: formatMad(Math.min(...prices), locale) })
        : pickLocalized(product.description, locale).slice(0, 200) || `${product.name}, ${product.brand.name}`,
    ...(image && { openGraph: { images: [{ url: imageKitUrl(image, { width: 1200 }), alt: product.name }] } }),
  });
}

export async function ProductPage({ locale, slug }: { locale: Locale; slug: string }) {
  const [product, reviews, strings] = await Promise.all([readProduct(slug, await currentArea()), readReviews(slug), marketStrings(locale)]);
  if (!product || !reviews) notFound();
  const { t, web } = translators(strings);
  const href = (path: string) => localeHref(locale, path);
  const category = pickLocalized(product.category.names, locale);
  return (
    <div className={`${PAGE} pb-20 md:pb-0`}>
      <NoteVisit kind="products" slug={product.slug} />
      <LivePage keys={[`product:${product.slug}`, ...product.offers.map((offer) => `storefront:${offer.shop.slug}` as const)]} old={showsOldCopy()} />
      <JsonLd data={productData(product, reviews, locale)} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: web("home"), item: `${site.url}${href("/market")}` },
            { "@type": "ListItem", position: 2, name: category, item: `${site.url}${href("/explore")}?category=${product.category.id}` },
            { "@type": "ListItem", position: 3, name: product.name },
          ],
        }}
      />
      <nav aria-label={web("categories")} className="mb-4 flex min-w-0 items-center gap-2 text-[13.5px] text-foreground-muted">
        <Link href={href("/market")} className="hover:text-heading">
          {web("home")}
        </Link>
        <span aria-hidden="true">/</span>
        <Link href={`${href("/explore")}?category=${product.category.id}`} className="hover:text-heading">
          {category}
        </Link>
      </nav>
      <ProductView product={{ ...product, related: [] }} reviews={reviews} similar={product.related.length > 0} />
      {product.related.length > 0 && (
        <div id="similar" className="mt-12 scroll-mt-[calc(var(--bar)+16px)]">
          <Section title={t("product.related")}>
            <ProductRail products={product.related} />
          </Section>
        </div>
      )}
    </div>
  );
}

/** schema.org Product: only what the page shows (real prices, real reviews or none). */
function productData(product: ProductDetail, reviews: ProductReviews, locale: Locale) {
  const prices = inStock(product);
  const listed = product.offers.flatMap((offer) => offer.variants.map((variant) => variant.price));
  const url = `${site.url}${localeHref(locale, `/products/${product.slug}`)}`;
  const description = pickLocalized(product.description, locale);
  const shown = prices.length > 0 ? prices : listed;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    url,
    brand: { "@type": "Brand", name: product.brand.name },
    category: pickLocalized(product.category.names, locale),
    ...(description && { description }),
    ...(product.images.length > 0 && { image: product.images.map((image) => imageKitUrl(image.path, { width: 1200 })) }),
    ...(shown.length > 0 && {
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "MAD",
        lowPrice: (Math.min(...shown) / 100).toFixed(2),
        highPrice: (Math.max(...shown) / 100).toFixed(2),
        offerCount: product.offers.length,
        availability: `https://schema.org/${prices.length > 0 ? "InStock" : "OutOfStock"}`,
      },
    }),
    ...(reviews.ratingAvg !== null && {
      aggregateRating: { "@type": "AggregateRating", ratingValue: (reviews.ratingAvg / 100).toFixed(1), reviewCount: reviews.count },
      review: reviews.reviews.slice(0, 5).map((review) => ({
        "@type": "Review",
        author: { "@type": "Person", name: review.author },
        datePublished: review.createdAt.slice(0, 10),
        reviewRating: { "@type": "Rating", ratingValue: review.rating },
        ...(review.text && { reviewBody: review.text }),
      })),
    }),
  };
}
