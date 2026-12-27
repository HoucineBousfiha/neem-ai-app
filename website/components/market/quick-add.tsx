"use client";

import { formatMad, MAX_QUANTITY_PER_LINE } from "@neem/marketplace";
import { awaySeller, canSell, citiesSelling, firstSize, sellersOf } from "@neem/lib/marketplace/offer-choice";
import type { ListingCard, ProductDetail } from "@neem/lib/server/marketplace/catalog";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { asGuest, marketFetch } from "@/lib/market/api";
import { addToCart, setCartQuantity, useCartQuantity } from "@/lib/market/cart-store";

import { useMarket } from "./context";
import { DeliverThere } from "./deliver-there";
import { Dialog } from "./dialog";
import { PRIMARY, Skeleton, TEXT_LINK, Thumb } from "./parts";
import { Quantity } from "./quantity";
import { SizeChips } from "./size-chips";

export type QuickAddProduct = Pick<ListingCard, "slug" | "name" | "brand" | "imagePath" | "icon"> & { offerVariantId?: string; /** From a chat: this shop's own price and sizes, when it delivers here. */ from?: string };

/** Size and quantity without leaving the page, as the app's quick add sheet. */
export function QuickAdd({ product, onClose }: { product: QuickAddProduct | null; onClose: () => void }) {
  const { t } = useMarket();
  return (
    <Dialog open={product !== null} onClose={onClose} title={t("card.addToCart")}>
      {product && <Choose key={product.slug} product={product} onClose={onClose} />}
    </Dialog>
  );
}

function Choose({ product, onClose }: { product: QuickAddProduct; onClose: () => void }) {
  const { t, shown: cities, cityName, deliversTo, href, locale } = useMarket();
  const [found, setDetail] = useState<ProductDetail | null>(null);
  const detail = useMemo(() => {
    const own = product.from ? found?.offers.filter((offer) => offer.shop.slug === product.from) : undefined;
    return found && own?.some((offer) => offer.variants.some((variant) => canSell(offer, variant.variantId))) ? { ...found, offers: own } : found;
  }, [found, product.from]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    let stopped = false;
    marketFetch<ProductDetail>(`marketplace/products/${encodeURIComponent(product.slug)}?city=${cities}`, asGuest)
      .then((read) => !stopped && setDetail(read))
      .catch(() => !stopped && setFailed(true));
    return () => {
      stopped = true;
    };
  }, [product.slug, cities, attempt]);

  const size = detail ? (picked ?? firstSize(detail, product.offerVariantId)) : null;
  const seller = detail && size ? sellersOf(detail, size)[0] : undefined;
  const line = seller?.variants.find((variant) => variant.variantId === size);
  // In stock, only not delivered here: say that, and where it goes.
  const away = detail && size ? awaySeller(detail, size) : null;
  const awayCities = away ? citiesSelling(detail!, size!) : [];
  const price = line?.price ?? away?.variants.find((variant) => variant.variantId === size)?.price;
  const inCart = useCartQuantity(line?.offerVariantId);

  return (
    <div>
      <div className="flex items-center gap-4">
        <Thumb path={product.imagePath} icon={product.icon} size={76} />
        <div className="min-w-0">
          <p className="font-semibold text-heading" dir="auto">
            {product.name}
          </p>
          <p className="text-[13.5px] text-foreground-muted">
            {product.brand}
            {(seller ?? away) && ` · ${(seller ?? away)!.shop.name}`}
          </p>
          {price !== undefined ? <p className="mt-1 text-[17px] font-semibold text-heading">{formatMad(price, locale)}</p> : !detail && !failed && <Skeleton className="mt-2 h-5 w-24" />}
        </div>
      </div>

      {failed && !detail ? (
        <button
          type="button"
          onClick={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
          className={`mt-6 text-[14.5px] ${TEXT_LINK}`}>
          {t("quickAdd.failed")}
        </button>
      ) : !detail ? (
        <div className="mt-6 flex gap-2">
          <Skeleton className="h-11 w-20 rounded-full" />
          <Skeleton className="h-11 w-20 rounded-full" />
        </div>
      ) : (
        <>
          <h3 className="mt-6 mb-2.5 text-[14px] font-semibold text-heading">{t("product.size")}</h3>
          <SizeChips product={detail} value={size} onPick={setPicked} />
          {!line && <p className="mt-4 text-[14px] text-foreground-muted">{away ? `${t("product.notHere", { city: cityName })} · ${deliversTo(awayCities)}` : t("product.outOfStock")}</p>}
        </>
      )}

      <div className="mt-7 flex items-center gap-3">
        {line && inCart > 0 ? (
          <>
            <Quantity value={inCart} min={0} max={MAX_QUANTITY_PER_LINE} name={product.name} onChange={(quantity) => setCartQuantity(line.offerVariantId, quantity)} />
            <Link href={href("/cart")} onClick={onClose} className={`${PRIMARY} flex-1`}>
              {t("quickAdd.viewCart")}
            </Link>
          </>
        ) : awayCities.length > 0 ? (
          <DeliverThere cities={awayCities} />
        ) : (
          <button type="button" disabled={!line} onClick={() => line && addToCart(line.offerVariantId)} className={`${PRIMARY} w-full`}>
            {t("card.addToCart")}
          </button>
        )}
      </div>
      <p className="mt-4 text-center text-[14px]">
        <Link href={href(`/products/${product.slug}`)} onClick={onClose} className={TEXT_LINK}>
          {t("quickAdd.details")}
        </Link>
      </p>
    </div>
  );
}
