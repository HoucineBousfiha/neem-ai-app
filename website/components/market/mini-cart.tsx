"use client";

import { formatMad } from "@neem/marketplace";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { CartIcon } from "@/components/icons";
import { stripLocale } from "@/lib/i18n";
import { useCartCount, usePricedCart } from "@/lib/market/cart-store";

import { useMarket } from "./context";
import { PANEL, useHoverPanel } from "./hover-panel";
import { PRIMARY, SECONDARY, Skeleton, Thumb } from "./parts";

const SHOWN = 4;

/** The cart in the header, with its count. Resting the mouse on it shows what is inside. */
export function MiniCart() {
  const pathname = usePathname();
  return <CartItem key={pathname} here={stripLocale(pathname) === "/cart"} />;
}

function CartItem({ here }: { here: boolean }) {
  const { t, href } = useMarket();
  const count = useCartCount();
  const { open, area } = useHoverPanel();
  return (
    <div {...area} className="relative">
      <Link
        href={href("/cart")}
        aria-label={count === 0 ? t("cart.open") : count === 1 ? t("cart.openOne") : t("cart.openMany", { count })}
        className="flex h-11 items-center gap-2 rounded-full px-2.5 text-[14px] font-medium text-heading hover:bg-surface-muted">
        <span className="relative">
          <CartIcon size={22} />
          <CountBadge count={count} />
        </span>
        <span className="ms-1 hidden xl:inline">{t("cart.title")}</span>
      </Link>
      {open && !here && count > 0 && <Preview />}
    </div>
  );
}

export function CountBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span aria-hidden="true" className="absolute -end-2.5 -top-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand px-1 text-[11px] font-semibold text-on-brand">
      {count > 99 ? "99+" : count}
    </span>
  );
}

function Preview() {
  const { t, web, href, city, locale } = useMarket();
  const priced = usePricedCart(city);
  const lines = priced.status === "ready" ? priced.cart.shops.flatMap((shop) => shop.lines) : null;
  // The cart page says what went wrong and tries again.
  if (priced.status === "error" || priced.status === "empty") return null;
  return (
    <div className={`${PANEL} end-0 hidden w-[360px] p-4 md:block`}>
      <h2 className="text-[15px] font-semibold text-heading">{web("cartPreview")}</h2>
      {lines === null ? (
        <div className="mt-3 space-y-3">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      ) : (
        <>
          <ul className="mt-1 divide-y divide-line">
            {lines.slice(0, SHOWN).map((line) => (
              <li key={line.offerVariantId}>
                <Link href={href(`/products/${line.product.slug}`)} className="group/line flex items-center gap-3 py-2.5">
                  <Thumb path={line.product.imagePath} icon={line.product.icon} size={52} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium text-heading underline-offset-2 group-hover/line:underline rtl:text-right" dir="auto">
                      {line.product.name}
                    </span>
                    <span className="block text-[12.5px] text-foreground-muted">
                      {line.quantity} × <bdi>{line.variantLabel}</bdi>
                    </span>
                  </span>
                  <span className="shrink-0 text-[14px] font-semibold text-heading">{formatMad(line.lineTotal, locale)}</span>
                </Link>
              </li>
            ))}
          </ul>
          {lines.length > SHOWN && <p className="pb-2 text-[13px] text-foreground-muted">{web("moreItems", { count: lines.length - SHOWN })}</p>}
          <p className="flex justify-between border-t border-line pt-3 text-[15px] font-semibold text-heading">
            <span>{t("cart.subtotal")}</span>
            {priced.status === "ready" && <span>{formatMad(priced.cart.subtotal, locale)}</span>}
          </p>
        </>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <Link href={href("/cart")} className={`${SECONDARY} px-3`}>
          {t("quickAdd.viewCart")}
        </Link>
        <Link href={href("/checkout")} className={`${PRIMARY} min-h-11 px-3 text-[14.5px]`}>
          {t("cart.checkout")}
        </Link>
      </div>
    </div>
  );
}
