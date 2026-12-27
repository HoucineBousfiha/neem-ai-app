"use client";

import Link from "next/link";

import { StoreBadges } from "@/components/landing/parts";

import { useMarket } from "../context";
import { FaceExample } from "../face-example";
import { CARD, PRIMARY, TEXT_LINK, Thumb, TITLE } from "../parts";
import { CodeLine, SendToApp, TryQr } from "./hand-over";

type Product = { slug: string; name: string; brand: string; imagePath: string | null; icon: string | null };

/**
 * One product, on its way from the website to the app (PLAN.md 7.15). On a phone: open the app on it,
 * or get the app and come back with the code. On a computer: the QR code that leads a phone here.
 */
export function TryPage({ product, code }: { product: Product; code: string }) {
  const { web, href } = useMarket();
  return (
    <section className="mx-auto grid max-w-[1040px] items-start gap-6 md:grid-cols-2 md:items-center md:gap-12">
      <FaceExample className="aspect-[4/3] rounded-2xl md:aspect-square" />
      <div>
        <h1 className={TITLE}>{web("simulateTitle")}</h1>
        <p className="mt-2.5 text-[15.5px] leading-relaxed text-pretty text-foreground-muted">{web("simulateBody")}</p>
        <Link href={href(`/products/${product.slug}`)} aria-label={`${web("simOffers")}: ${product.name}`} className={`${CARD} mt-5 flex items-center gap-3.5 p-3 hover:border-mark/40`}>
          <Thumb path={product.imagePath} icon={product.icon} size={56} />
          <span className="min-w-0">
            <span dir="auto" className="line-clamp-2 text-[15.5px] leading-snug font-semibold text-heading rtl:text-right">
              {product.name}
            </span>
            <span dir="auto" className="block truncate text-[13.5px] text-foreground-muted rtl:text-right">
              {product.brand}
            </span>
          </span>
        </Link>

        <div className="mt-5 pointer-fine:hidden">
          <a href={`neemaiapp://try/${product.slug}`} className={`${PRIMARY} w-full`}>
            {web("openApp")}
          </a>
          <h2 className="mt-7 text-[17px] font-semibold text-heading">{web("tryNoApp")}</h2>
          <div className="mt-1">
            <CodeLine code={code} text="tryNoAppBody" />
          </div>
          <StoreBadges soon className="mt-4" />
        </div>
        <div className="mt-6 flex items-center gap-5 pointer-coarse:hidden">
          <TryQr slug={product.slug} className="w-[148px] shrink-0" />
          <div>
            <h2 className="text-[17px] leading-snug font-semibold text-heading">{web("tryScan")}</h2>
            <p className="mt-1 text-[14px] leading-relaxed text-foreground-muted">{web("tryScanBody")}</p>
            <div className="mt-1">
              <CodeLine code={code} text="tryCode" />
            </div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
          <SendToApp product={product} />
          <Link href={`${href("/explore")}?sim=1`} className={`flex min-h-11 items-center text-[14px] ${TEXT_LINK}`}>
            {web("tryOthers")}
          </Link>
        </div>
      </div>
    </section>
  );
}
