"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { stripLocale } from "@/lib/i18n";

import { useMarket } from "./context";
import { Message, PAGE, PRIMARY } from "./parts";

/** A product or shop that isn't here (any more), and the way back. */
export function MarketNotFound({ more }: { more?: React.ReactNode }) {
  const { t, web, href } = useMarket();
  const pathname = stripLocale(usePathname());
  const page = pathname.startsWith("/products/") ? "product" : pathname.startsWith("/shops/") ? "shopPage" : null;
  return (
    <div className={PAGE}>
      <Message title={page ? t(`${page}.notFoundTitle`) : web("pageNotFound")} body={page ? t(`${page}.notFoundBody`) : undefined}>
        <Link href={href("/market")} className={PRIMARY}>
          {t("product.backHome")}
        </Link>
      </Message>
      {more}
    </div>
  );
}
