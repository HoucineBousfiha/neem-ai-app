"use client";

import Link from "next/link";

import { useMarket } from "./context";
import { CARD, SECONDARY, TEXT_LINK } from "./parts";

/** The simulation stays in the app (PLAN.md 7.2): a phone opens it on this product, a computer learns about it. */
export function SimulateInApp({ path }: { path: string }) {
  const { web, href } = useMarket();
  return (
    <section className={`${CARD} p-5`}>
      <h2 className="text-[16px] font-semibold text-heading">{web("simulateTitle")}</h2>
      <p className="mt-1 text-[14px] leading-relaxed text-foreground-muted">{web("simulateBody")}</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <a href={`neemaiapp://${path}`} className={`${SECONDARY} hidden pointer-coarse:inline-flex`}>
          {web("simulate")}
        </a>
        <Link href={href("/#download")} className={`flex min-h-11 items-center text-[14px] ${TEXT_LINK}`}>
          {web("getApp")}
        </Link>
      </div>
    </section>
  );
}
