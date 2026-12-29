import type { ShopSummary } from "@neem/lib/server/marketplace/catalog";
import { formatMad, pickLocalized } from "@neem/marketplace";
import Link from "next/link";

import { ArrowRightIcon, CategoryIcon, VerifiedIcon } from "@/components/icons";
import { listCategories, listCities, readHome, readSearch, showsOldCopy } from "@/lib/data/marketplace";
import { localeHref, type Locale } from "@/lib/i18n";
import { listKeys } from "@/lib/market/list-keys";
import { parseArea } from "@neem/shared/marketplace/area";
import { areaNames } from "@/lib/market/area-names";
import { currentArea } from "@/lib/market/city";
import { marketStrings } from "@/lib/market/strings";
import { translators } from "@/lib/market/t";

import { ConcernPicker, DealsBand, HowItWorks, Opening, SellBanner, TryBand } from "./banners";
import { HomeFeed } from "./home-feed";
import { LivePage } from "./live";
import { CARD, Message, PAGE, RatingStar, SECONDARY, ShopLogo } from "./parts";
import { ProductRail } from "./product-card";
import { Scroller } from "./scroller";
import { ShowEveryCity } from "./show-every-city";

/** Prices "to start with", in centimes. */
const START_PRICE = 15000;

/**
 * The marketplace's Home for the visitor's cities, one question at a time: what is this, which kind,
 * what is cheaper now, what does my skin need, who sells, everything, will it work on me, how do I pay.
 */
export async function MarketHome({ locale }: { locale: Locale }) {
  const area = await currentArea();
  const [strings, home, all, cheap, categories, cities] = await Promise.all([
    marketStrings(locale),
    readHome(area),
    readSearch("ai=0", area),
    readSearch(`ai=0&max=${START_PRICE}`, area),
    listCategories(locale),
    listCities(locale),
  ]);
  const say = translators(strings);
  const { t, web } = say;
  const href = (path: string) => localeHref(locale, path);
  const { everywhere, shownPlace } = areaNames(t, cities, parseArea(area));
  const main = categories.filter((category) => category.parentId === null);
  const sold = new Set(all.facets.categories.map((entry) => entry.id));
  // The largest cut really on sale, rounded as the cards round it.
  const cut = Math.max(0, ...home.deals.map(discountOf));
  const few = home.shops.length <= 4;

  return (
    <div className={`${PAGE} space-y-9 sm:space-y-12`}>
      <LivePage keys={listKeys([...home.deals, ...all.cards])} old={showsOldCopy()} />
      <Opening
        web={web}
        href={href}
        under={cheap.total > 1 ? { price: formatMad(START_PRICE, locale), body: everywhere ? web("underBodyAll", { count: cheap.total }) : web("underBody", { count: cheap.total, city: shownPlace }), query: `max=${START_PRICE}` } : null}
      />

      <nav aria-label={web("categories")}>
        <ul className="grid grid-cols-4 gap-x-1 gap-y-4 sm:grid-cols-6 lg:grid-cols-12">
          {main.map((category) => (
            <li key={category.id}>
              <Link href={`${href("/explore")}?category=${category.id}`} className="group flex flex-col items-center gap-2 text-center text-[12.5px] leading-tight font-medium text-heading sm:text-[13px]">
                <span className="flex size-[58px] items-center justify-center rounded-full border border-line bg-surface text-mark transition-colors group-hover:border-mark/50 group-hover:bg-highlight sm:size-16">
                  <CategoryIcon name={category.icon} size={26} />
                </span>
                {category.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {cut > 0 && (
        <DealsBand title={t("home.deals")} percent={cut} few={home.deals.length <= 3} web={web} href={href}>
          <ProductRail products={home.deals} />
        </DealsBand>
      )}

      {all.facets.concerns.length > 2 && <ConcernPicker concerns={all.facets.concerns.slice(0, 9)} say={say} href={href} />}

      {home.shops.length > 0 && (
        <Section title={t("home.shops")} more={{ label: t("home.seeAll"), href: `${href("/explore")}?show=shops` }}>
          {/* A few shops share the row; more of them scroll. */}
          <Scroller className={`-mx-4 snap-x scroll-px-4 gap-2.5 px-4 sm:mx-0 sm:scroll-px-0 sm:gap-4 sm:px-0 ${few ? "lg:grid lg:auto-cols-fr lg:grid-flow-col" : ""}`}>
            {home.shops.map((shop) => (
              <div key={shop.slug} className={`w-[270px] shrink-0 snap-start ${few ? "lg:w-auto" : ""}`}>
                <ShopCard shop={shop} href={href(`/shops/${shop.slug}`)} locale={locale} products={t("shop.products", { count: shop.productCount })} verified={t("shop.verified")} />
              </div>
            ))}
          </Scroller>
        </Section>
      )}

      {all.total > 0 ? (
        <HomeFeed key={area} first={{ cards: all.cards, total: all.total }} categories={main.filter((category) => sold.has(category.id))} />
      ) : (
        <Message title={everywhere ? t("explore.emptyCategory") : t("home.emptyTitle", { city: shownPlace })} body={everywhere ? undefined : t("home.emptyBody")}>
          {!everywhere && <ShowEveryCity />}
        </Message>
      )}

      <TryBand web={web} href={href} />

      <HowItWorks web={web} />

      {home.brands.length > 0 && (
        <Section title={t("explore.popularBrands")}>
          <ul className="flex flex-wrap gap-2">
            {home.brands.map((brand) => (
              <li key={brand.slug}>
                <Link href={`${href("/explore")}?brand=${brand.slug}`} className={SECONDARY}>
                  {brand.name}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <SellBanner say={say} href={href} />
    </div>
  );
}

const discountOf = ({ price, compareAtPrice }: { price: number; compareAtPrice: number | null }) => (compareAtPrice && compareAtPrice > price ? Math.round((1 - price / compareAtPrice) * 100) : 0);

export function Section({ title, more, children }: { title: string; more?: { label: string; href: string }; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-3.5 flex items-center justify-between gap-4">
        <h2 className="text-[19px] font-semibold text-heading sm:text-[21px]">{title}</h2>
        {more && (
          <Link href={more.href} aria-label={`${more.label}: ${title}`} className="flex h-11 shrink-0 items-center gap-1.5 text-[14px] font-semibold text-mark underline-offset-4 hover:underline">
            {more.label} <ArrowRightIcon size={15} className="rtl:-scale-x-100" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function ShopCard({ shop, href, locale, products, verified }: { shop: ShopSummary; href: string; locale: Locale; products: string; verified: string }) {
  return (
    <Link href={href} className={`${CARD} flex h-full items-center gap-3 p-4 hover:border-mark/40`}>
      <ShopLogo name={shop.name} path={shop.logoPath} size={48} />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-[15px] font-semibold text-heading">
          <span className="truncate">{shop.name}</span>
          {shop.verified && (
            <span role="img" aria-label={verified} className="shrink-0 text-mark">
              <VerifiedIcon size={16} />
            </span>
          )}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-foreground-muted">
          {shop.ratingAvg !== null && (
            <span className="flex shrink-0 items-center gap-1 font-semibold text-foreground">
              <RatingStar size={12} /> {(shop.ratingAvg / 100).toFixed(1)}
            </span>
          )}
          <span className="truncate">{[shop.city && pickLocalized(shop.city, locale), products].filter(Boolean).join(" · ")}</span>
        </span>
      </span>
    </Link>
  );
}
