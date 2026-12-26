"use client";

import type { ListingCard } from "@neem/lib/server/marketplace/catalog";
import Link from "next/link";

import { ArrowRightIcon } from "@/components/icons";
import { useResource } from "@/lib/market/resource";

import { LoadFailed, Nothing } from "../account/states";
import { useMember } from "../account/member";
import { usePersonal } from "../account/personal";
import { useMarket } from "../context";
import { formatDay } from "../dates";
import { FaceExample } from "../face-example";
import { CARD, PRIMARY, SECONDARY, Skeleton, TEXT_LINK, TITLE } from "../parts";
import { ProductRail } from "../product-card";
import { frameUrl, mainConcerns, productBrand, productTitle, type Simulation } from "./simulation";

const LIST = "grid gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3";

/** Simulate, the app's tab on the web: what it shows, the person's own results, the products to try it with. Starting one needs the phone's camera. */
export function SimulatePage({ products }: { products: ListingCard[] }) {
  const { t, web, href } = useMarket();
  return (
    <>
      <section className="grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-10 lg:gap-16">
        <FaceExample className="aspect-[4/3] rounded-2xl md:order-last md:aspect-[5/4]" />
        <div>
          <h1 className={TITLE}>{t("simulate.subtitle")}</h1>
          <p className="mt-3 max-w-[480px] text-[15.5px] leading-relaxed text-pretty text-foreground-muted">{web("simStartBody")}</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a href="neemaiapp://simulate" className={`${PRIMARY} pointer-fine:hidden`}>
              {web("simStart")}
            </a>
            <Link href={href("/#download")} className={`${PRIMARY} pointer-coarse:hidden`}>
              {web("simGet")}
            </Link>
          </div>
          <p className="mt-5 max-w-[480px] text-[13px] leading-relaxed text-foreground-muted">{t("simulate.disclaimer")}</p>
        </div>
      </section>
      <Mine />
      {products.length > 0 && (
        <section className="mt-12">
          <div className="mb-3.5 flex items-center justify-between gap-4">
            <h2 className="text-[19px] font-semibold text-heading sm:text-[21px]">{web("simPick")}</h2>
            <Link href={`${href("/explore")}?sim=1`} className={`flex h-11 shrink-0 items-center gap-1.5 text-[14px] ${TEXT_LINK}`}>
              {t("home.seeAll")} <ArrowRightIcon size={15} className="rtl:-scale-x-100" />
            </Link>
          </div>
          <ProductRail products={products} />
        </section>
      )}
    </>
  );
}

/** The person's saved simulations, newest first, under the one still being made. */
function Mine() {
  const { t, web, requireAccount } = useMarket();
  const p = usePersonal();
  const member = useMember();
  const saved = useResource<{ simulations: Simulation[] }>("simulations?which=saved");
  const open = useResource<{ simulations: Simulation[] }>("simulations?which=open");
  const running = open.data?.simulations.find((one) => !one.savedAt && one.status !== "completed");
  return (
    <section className="mt-12">
      <h2 className="mb-3.5 text-[19px] font-semibold text-heading sm:text-[21px]">{t("simulate.historyTitle")}</h2>
      {member.status === "guest" ? (
        <div className={`${CARD} flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center sm:px-6`}>
          <p className="max-w-[520px] text-[15px] leading-relaxed text-pretty text-foreground">{web("simGuest")}</p>
          <button type="button" onClick={() => requireAccount({ kind: "skin" })} className={`${SECONDARY} shrink-0`}>
            {t("profile.signIn")}
          </button>
        </div>
      ) : saved.status === "error" ? (
        <LoadFailed title={t("simulate.historyTitle")} retry={() => void saved.reload()} />
      ) : saved.status === "loading" ? (
        <div className={LIST} aria-busy="true">
          <Skeleton className="h-[132px] rounded-xl" />
          <Skeleton className="h-[132px] rounded-xl" />
        </div>
      ) : saved.data.simulations.length === 0 && !running ? (
        <Nothing title={p("history.emptyTitle")} body={p("history.emptyBody")} />
      ) : (
        <ul className={LIST}>
          {running && (
            <li>
              <article className={`${CARD} flex h-full items-center gap-4 p-4`}>
                <Split simulation={running} />
                <div className="min-w-0">
                  <h3 className="text-[15.5px] leading-snug font-semibold text-heading">{p(running.status === "failed" ? "history.failedTitle" : "history.runningTitle")}</h3>
                  <p className="mt-1 line-clamp-3 text-[13.5px] leading-relaxed text-foreground-muted">{running.status === "failed" ? p("history.failedBody") : productTitle(running)}</p>
                </div>
              </article>
            </li>
          )}
          {saved.data.simulations.map((simulation) => (
            <li key={simulation.id}>
              <Card simulation={simulation} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Card({ simulation }: { simulation: Simulation }) {
  const { locale, href, concern } = useMarket();
  const p = usePersonal();
  const title = productTitle(simulation) ?? p("history.cardTitle");
  const brand = productBrand(simulation);
  return (
    <Link href={href(`/simulate/${simulation.id}`)} className={`${CARD} group flex h-full items-center gap-4 p-4 hover:border-mark/40`}>
      <Split simulation={simulation} />
      <span className="min-w-0 flex-1">
        <span dir="auto" className="line-clamp-2 text-[15.5px] leading-snug font-semibold text-heading underline-offset-2 group-hover:underline rtl:text-right">
          {title}
        </span>
        {brand && (
          <span dir="auto" className="block truncate text-[13.5px] text-foreground-muted rtl:text-right">
            {brand}
          </span>
        )}
        <span className="mt-1.5 line-clamp-1 text-[13.5px] text-foreground">
          {mainConcerns(simulation)
            .map((entry) => concern(entry.concern))
            .join(locale === "ar" ? "، " : ", ")}
        </span>
        <span className="mt-0.5 block text-[12.5px] text-foreground-muted">{formatDay(simulation.savedAt ?? simulation.createdAt, locale)}</span>
      </span>
    </Link>
  );
}

/** Day 0 beside the last day there is, as one face. */
function Split({ simulation }: { simulation: Simulation }) {
  const p = usePersonal();
  const before = frameUrl(simulation.frames.find((frame) => frame.day === 0), "thumb");
  const after = frameUrl(simulation.frames.find((frame) => frame.day === 90), "thumb");
  const photo = "absolute inset-0 size-full object-cover object-[50%_20%]";
  return (
    <span role="img" aria-label={p("history.latestLabel")} className="relative block size-[100px] shrink-0 overflow-hidden rounded-xl bg-[var(--neem-stage)]">
      {/* Private photos, signed at this size. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {before && <img src={before} alt="" className={photo} />}
      {after && (
        <span className="absolute inset-0 [clip-path:inset(0_0_0_50%)] rtl:[clip-path:inset(0_50%_0_0)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={after} alt="" className={photo} />
        </span>
      )}
      {before && after && <span className="absolute inset-y-0 left-1/2 w-px bg-white/85" />}
    </span>
  );
}
