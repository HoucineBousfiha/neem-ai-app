"use client";

import Link from "next/link";
import { useState } from "react";

import { SplitCompare } from "@/components/landing/face-compare";
import { ChevronDownIcon } from "@/components/icons";
import { useResource } from "@/lib/market/resource";

import { SignInCard } from "../account/account-frame";
import { useMember } from "../account/member";
import { usePersonal } from "../account/personal";
import { LoadFailed, Nothing } from "../account/states";
import { useMarket } from "../context";
import { formatDay } from "../dates";
import { CARD, PRIMARY, SECONDARY, Skeleton, TITLE } from "../parts";
import { ReportButton } from "../report";
import { frameUrl, mainConcerns, productBrand, productTitle, type Simulation } from "./simulation";

const DAYS = [30, 60, 90] as const;

/** One saved simulation: Day 0 against the day chosen, under one line to drag; what it was made with and for. */
export function SimulationPage({ id }: { id: string }) {
  const { t, web, href } = useMarket();
  const member = useMember();
  const simulation = useResource<Simulation>(`simulations/${id}`);
  const saved = useResource<{ simulations: Simulation[] }>("simulations?which=saved");
  // The list usually has it already: it shows at once.
  const shown = simulation.data ?? saved.data?.simulations.find((one) => one.id === id);
  return (
    <>
      <Link href={href("/simulate")} className="-ms-1.5 mb-2 flex min-h-10 w-fit items-center gap-1 text-[14px] font-medium text-foreground-muted hover:text-heading">
        <ChevronDownIcon size={16} className="rotate-90 rtl:-rotate-90" />
        {t("simulate.historyTitle")}
      </Link>
      {member.status === "guest" ? (
        <SignInCard title={t("simulate.historyTitle")} body={web("simGuest")} reason={{ kind: "skin" }} />
      ) : shown ? (
        <View simulation={shown} />
      ) : simulation.status === "error" ? (
        saved.status === "ready" ? (
          <Nothing title={web("simNotFound")} body={web("simNotFoundBody")} to={href("/simulate")} action={t("simulate.historyTitle")} />
        ) : (
          <LoadFailed title={t("simulate.historyTitle")} retry={() => void simulation.reload()} />
        )
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:gap-10" aria-busy="true">
          <Skeleton className="aspect-[5/6] max-h-[640px] rounded-2xl" />
          <div className="space-y-4">
            <Skeleton className="h-9 w-3/4" />
            <Skeleton className="h-11 w-64" />
            <Skeleton className="h-24" />
          </div>
        </div>
      )}
    </>
  );
}

function View({ simulation }: { simulation: Simulation }) {
  const { web, locale, href, concern } = useMarket();
  const p = usePersonal();
  const [day, setDay] = useState<(typeof DAYS)[number]>(90);
  const frameOf = (wanted: number) => simulation.frames.find((frame) => frame.day === wanted);
  const before = frameUrl(frameOf(0), "full");
  const after = frameUrl(frameOf(day), "full");
  const title = productTitle(simulation) ?? p("history.cardTitle");
  const brand = productBrand(simulation);
  const locked = simulation.frames.some((frame) => frame.status === "locked");
  // Written in the language it was made in; else the app's own neutral line.
  const summary = (simulation.locale === locale && simulation.summaries?.[`day${day}`]) || p(`simulation.summary.day${day}`);
  const photo = "absolute inset-0 size-full object-cover object-[50%_20%]";
  const tag = "pointer-events-none absolute bottom-3 rounded-full bg-brand-deep px-3 py-1 text-[13px] font-semibold text-on-brand";
  return (
    <div className="grid items-start gap-6 md:grid-cols-2 lg:gap-10">
      <figure className="relative -mx-4 aspect-[5/6] max-h-[72dvh] w-auto overflow-hidden bg-[var(--neem-stage)] sm:mx-0 sm:rounded-2xl">
        {before && after && (
          <SplitCompare
            key={day}
            className="absolute inset-0"
            faces={{
              label: p("simulation.compareLabel", { day }),
              // Private photos, signed at this size.
              // eslint-disable-next-line @next/next/no-img-element
              before: <img src={before} alt={p("simulation.day", { day: 0 })} draggable={false} className={photo} />,
              // eslint-disable-next-line @next/next/no-img-element
              after: <img src={after} alt={p("simulation.day", { day })} draggable={false} className={photo} />,
            }}
          />
        )}
        <span className={`${tag} start-3`}>{p("simulation.day", { day: 0 })}</span>
        <span className={`${tag} end-3`}>{p("simulation.day", { day })}</span>
      </figure>
      <div className="min-w-0">
        <h1 className={TITLE}>
          <bdi>{title}</bdi>
        </h1>
        <p className="mt-1.5 text-[14.5px] text-foreground-muted">
          {brand && (
            <>
              <bdi>{brand}</bdi> ·{" "}
            </>
          )}
          {formatDay(simulation.savedAt ?? simulation.createdAt, locale)}
        </p>
        <div role="radiogroup" aria-label={p("simulation.timelineLabel")} className="mt-6 grid max-w-[420px] grid-cols-3 gap-1 rounded-full bg-surface-muted p-1">
          {DAYS.map((entry) => {
            const ready = frameUrl(frameOf(entry), "full") !== null;
            return (
              <button
                key={entry}
                type="button"
                role="radio"
                aria-checked={entry === day}
                disabled={!ready}
                onClick={() => setDay(entry)}
                className={`h-11 rounded-full text-[14.5px] disabled:opacity-45 ${entry === day ? "bg-surface font-semibold text-heading shadow-[0_1px_4px_rgb(0_0_0/0.12)]" : "font-medium text-foreground-muted enabled:hover:text-heading"}`}>
                {p("simulation.day", { day: entry })}
              </button>
            );
          })}
        </div>
        <p className="mt-5 max-w-[520px] text-[15.5px] leading-relaxed text-pretty text-foreground">{summary}</p>
        {locked && <p className="mt-2 text-[14px] text-foreground-muted">{web("simLocked")}</p>}
        <ul className="mt-5 flex flex-wrap gap-2">
          {mainConcerns(simulation).map((entry) => (
            <li key={entry.concern} className="rounded-full bg-highlight px-3 py-1.5 text-[13.5px] font-medium text-heading">
              {concern(entry.concern)}
            </li>
          ))}
        </ul>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          {simulation.listing && (
            <Link href={href(`/products/${simulation.listing.slug}`)} className={PRIMARY}>
              {web("simOffers")}
            </Link>
          )}
          <a href={`neemaiapp://simulate/simulation?simulationId=${simulation.id}&from=history`} className={`${SECONDARY} pointer-fine:hidden`}>
            {web("simOpenApp")}
          </a>
        </div>
        <p className={`${CARD} mt-7 max-w-[520px] px-4 py-3 text-[13px] leading-relaxed text-foreground-muted`}>{p("simulation.disclaimer")}</p>
        <ReportButton target={{ kind: "simulation", subject: simulation.id, day, label: title }} className="mt-2" />
      </div>
    </div>
  );
}
