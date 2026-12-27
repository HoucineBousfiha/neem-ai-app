"use client";

import Link from "next/link";

import { useMarket } from "./context";
import { CARD, SECONDARY } from "./parts";
import { CodeLine, SendToApp, TryQr } from "./skin/hand-over";

/**
 * "See it on you before you buy", on the product's page. The simulation runs in the app (PLAN.md
 * 7.15), so this hands the product over: a computer shows the code to point a phone at, a phone goes
 * on to the app, and an account keeps it waiting there.
 */
export function SimulateInApp({ product, code }: { product: { slug: string; name: string }; code: string }) {
  const { web, href } = useMarket();
  return (
    <section className={`${CARD} p-5`}>
      <h2 className="text-[17px] font-semibold text-heading">{web("simulateTitle")}</h2>
      <p className="mt-1 text-[14px] leading-relaxed text-pretty text-foreground-muted">{web("simulateBody")}</p>
      <div className="mt-4 flex items-center gap-4 pointer-coarse:hidden">
        <TryQr slug={product.slug} className="w-[112px] shrink-0" />
        <div className="min-w-0">
          <p className="text-[14.5px] leading-snug font-semibold text-heading">{web("tryScan")}</p>
          <div className="mt-1.5">
            <CodeLine code={code} text="tryCode" />
          </div>
        </div>
      </div>
      <Link href={href(`/try/${product.slug}`)} className={`${SECONDARY} mt-4 w-full pointer-fine:hidden`}>
        {web("simulate")}
      </Link>
      <SendToApp product={product} className="mt-4 w-full justify-center pointer-coarse:mt-2.5" />
    </section>
  );
}
