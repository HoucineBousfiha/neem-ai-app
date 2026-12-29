"use client";

import { formatMad } from "@neem/marketplace";
import type { ListingCard } from "@neem/lib/server/marketplace/catalog";

import { CartIcon, MapPinIcon } from "@/components/icons";
import { addToCart, useCartQuantity } from "@/lib/market/cart-store";

import { useMarket } from "./context";
import { Heart } from "./heart";
import { CARD, ProductImage, RatingStar } from "./parts";
import { noteOpened, ReadyLink } from "./product-link";
import { Scroller } from "./scroller";

/** How wide a card's photo is: its page asks for the same one first (`ProductSkeleton`, `Gallery`). */
export const CARD_PHOTO = "(min-width: 1240px) 250px, (min-width: 640px) 30vw, 50vw";

const WIDE = { card: "xl:flex-row", photo: "xl:w-[42%] xl:shrink-0", words: "xl:p-5", name: "xl:min-h-0 xl:text-[18px] xl:leading-snug xl:font-semibold", price: "xl:text-[21px]" };

/**
 * The one product card, as in the app: photo, name, who makes and sells it, the price with the cart
 * beside it. Several sizes, or already in the cart: the cart opens quick add instead. `wide`: the
 * photo stands beside the words on a wide window, for a list of one or two.
 */
export function ProductCard({ product, hideShop = false, preload = false, wide }: { product: ListingCard; hideShop?: boolean; preload?: boolean; wide?: boolean; }) {
  const { t, web, locale, href, quickAdd, notify, deliversTo: goesTo } = useMarket();
  // Not delivered to the buyer's city: where it goes, in place of the rating and the cart.
  const deliversTo = product.cities ? goesTo(product.cities) : null;
  const inCart = useCartQuantity(product.offerVariantId);
  const discount = product.compareAtPrice ? Math.round((1 - product.price / product.compareAtPrice) * 100) : 0;
  const add = () => {
    if (product.sizeCount > 1 || inCart > 0) return quickAdd(product);
    addToCart(product.offerVariantId);
    notify({ id: "cart", tone: "good", title: web("addedToCart"), action: { label: t("quickAdd.viewCart"), href: href("/cart") } });
  };
  return (
    <article className={`${CARD} group relative flex flex-col overflow-hidden transition-colors hover:border-mark/40 ${wide ? WIDE.card : ""}`}>
      <div className={`relative aspect-square ${wide ? WIDE.photo : ""}`}>
        <ProductImage path={product.imagePath} icon={product.icon} sizes={CARD_PHOTO} preload={preload} />
        <div className="absolute inset-x-2 bottom-2 flex gap-1">
          {discount > 0 && <span dir="ltr" className="rounded-md bg-[var(--neem-alert-error)] px-1.5 py-0.5 text-[11.5px] font-semibold text-white">−{discount}%</span>}
          {product.simulatable && <span className="truncate rounded-md bg-highlight px-1.5 py-0.5 text-[11.5px] font-semibold text-heading">{t("card.aiSimulate")}</span>}
        </div>
        <Heart product={product} className="absolute end-1.5 top-1.5 z-10 bg-surface/90 shadow-[0_1px_4px_rgb(0_0_0/0.12)]" />
      </div>
      <div className={`flex min-w-0 flex-1 flex-col px-3 pt-2.5 pb-3 ${wide ? WIDE.words : ""}`}>
        <h3 className={`line-clamp-2 min-h-[40px] text-[14.5px] leading-[20px] font-medium text-foreground ${wide ? WIDE.name : ""}`}>
          <ReadyLink href={href(`/products/${product.slug}`)} onClick={() => noteOpened(product)} className="underline-offset-2 outline-none group-has-[a:hover]:underline after:absolute after:inset-0 focus-visible:after:rounded-xl focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-mark" dir="auto">
            {product.name}
          </ReadyLink>
        </h3>
        <p dir="auto" className="mt-0.5 truncate text-[12.5px] text-foreground-muted rtl:text-right">{hideShop ? product.brand : `${product.brand} · ${product.shop.name}`}</p>
        <p className="mt-1 flex h-4 items-center gap-1 text-[12.5px] text-foreground-muted">
          {deliversTo ? (
            <span className="flex min-w-0 items-center gap-1 font-medium text-mark">
              <MapPinIcon size={13} className="shrink-0" />
              <span className="truncate">{deliversTo}</span>
            </span>
          ) : product.ratingAvg !== null ? (
            <>
              <RatingStar size={12} />
              <span className="font-semibold text-foreground">{(product.ratingAvg / 100).toFixed(1)}</span>({product.ratingCount})
            </>
          ) : (
            t(product.shopCount === 1 ? "card.shopsOne" : "card.shopsMany", { count: product.shopCount })
          )}
        </p>
        <div className="mt-1 flex min-h-[46px] flex-1 flex-col justify-end pe-11 max-[359px]:pe-7">
          {product.compareAtPrice && <s className="text-[12.5px] leading-tight text-foreground-muted">{formatMad(product.compareAtPrice, locale)}</s>}
          <p className={`text-[16px] leading-tight font-semibold whitespace-nowrap text-heading max-[359px]:text-[14px] ${wide ? WIDE.price : ""}`}>{formatMad(product.price, locale)}</p>
        </div>
      </div>
      {!deliversTo && (
        <button
          type="button"
          onClick={add}
          title={inCart > 0 ? undefined : t("card.addToCart")}
          aria-label={inCart > 0 ? t("quickAdd.change", { count: inCart }) : `${t("card.addToCart")}: ${product.name}`}
          className={`absolute end-2 bottom-2 flex size-10 after:absolute after:-inset-1.5 max-[359px]:end-1.5 max-[359px]:size-8 items-center justify-center rounded-full border-[1.5px] border-brand text-[15px] font-semibold active:brightness-90 ${inCart > 0 ? "bg-brand text-on-brand hover:brightness-125" : "bg-surface text-mark hover:bg-brand hover:text-on-brand"}`}>
          {inCart > 0 ? inCart : <CartIcon size={18} />}
        </button>
      )}
    </article>
  );
}

/** A row of cards that scrolls sideways, on the page's margin. */
export function ProductRail({ products, preload = false, hideShop }: { products: ListingCard[]; preload?: boolean; hideShop?: boolean }) {
  return (
    <Scroller className="-mx-4 snap-x scroll-px-4 gap-2.5 px-4 sm:mx-0 sm:scroll-px-0 sm:gap-4 sm:px-0">
      {products.map((product, index) => (
        <div key={product.slug} className="w-[160px] shrink-0 snap-start sm:w-[200px]">
          <ProductCard product={product} preload={preload && index < 5} hideShop={hideShop} />
        </div>
      ))}
    </Scroller>
  );
}
