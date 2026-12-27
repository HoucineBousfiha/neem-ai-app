"use client";

import { type Area, deliverTo, everyCity, isComplete, isOneCity, onlyCity, startingArea, toggleCity } from "@neem/shared/marketplace/area";
import { useRef, useState } from "react";

import { ArrowRightIcon, CheckIcon, MapPinIcon, SearchIcon, TruckIcon } from "@/components/icons";
import type { City } from "@/lib/data/marketplace";
import { locateCity, type Located } from "@/lib/market/locate";

import { useMarket } from "./context";
import { Dialog } from "./dialog";
import { FIELD, PRIMARY, TEXT_LINK } from "./parts";
import { useLocationMessage } from "./your-city";

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export type CityRequest = { mode: "cities" } | { mode: "delivery"; /** Only these (where a product is delivered). */ among?: readonly string[] };

/**
 * The cities (PLAN.md 7.17), as the app's sheet: products of one city, of several, or of all of them,
 * used once "Show …" is pressed. A parcel still goes to one place: the line above the button says
 * which, and Change picks another here. `delivery`: only where orders go, from the cart, the checkout
 * or a product that isn't delivered here.
 */
export function CityDialog({ request, onClose }: { request: CityRequest | null; onClose: () => void }) {
  const { t, cities, area, nameOf, setArea, setCity, deliverHere } = useMarket();
  const [draft, setDraft] = useState<Area>(area);
  const [changing, setChanging] = useState(false);
  const [query, setQuery] = useState("");
  const [locating, setLocating] = useState(false);
  const [located, setLocated] = useState<Located | null>(null);
  const locationMessage = useLocationMessage();
  const list = useRef<HTMLDivElement>(null);
  const asked = useRef(0);

  // Opened again: from what is chosen now.
  const [seen, setSeen] = useState(request);
  if (request !== seen) {
    setSeen(request);
    if (request) {
      setDraft(area);
      setChanging(false);
      setQuery("");
      setLocating(false);
      setLocated(null);
    }
  }
  const close = () => {
    // An answer that comes later is no longer wanted.
    asked.current++;
    onClose();
  };

  const several = request?.mode === "cities" && !changing;
  const among = request?.mode === "delivery" ? request.among : undefined;
  const only = among ?? (changing ? draft.shown : null);
  const listed = cities.filter((entry) => (!only || only.includes(entry.id)) && (plain(entry.name).includes(plain(query)) || entry.id.includes(plain(query))));
  const current = changing ? draft.city : area.city;

  const change = (on: boolean) => {
    setChanging(on);
    setQuery("");
    list.current?.parentElement?.scrollTo({ top: 0 });
  };
  const pickOne = (id: string) => {
    if (changing) {
      setDraft(deliverTo(draft, id));
      return change(false);
    }
    if (among) deliverHere(id);
    // From the cart or the checkout, the page behind already shows it.
    else setCity(id);
    close();
  };
  const edit = (next: Area) => {
    setLocated(null);
    setDraft(next);
  };
  const locate = async () => {
    const turn = ++asked.current;
    setLocating(true);
    setLocated(null);
    const result = await locateCity(cities);
    if (turn !== asked.current) return;
    setLocating(false);
    if (result.status !== "found") return setLocated(result);
    setQuery("");
    setDraft((now) => (now.shown && now.shown.length > 1 ? deliverTo(now, result.cityId) : startingArea(result.cityId, cities)));
  };

  const ready = isComplete(draft);
  const label = !ready ? t("city.pickOne") : !draft.shown ? t("city.showAll") : draft.shown.length === 1 ? t("city.showOne", { city: nameOf(draft.shown[0]!) }) : t("city.showSeveral", { count: draft.shown.length });
  // Every city ticked has no shop yet: said here rather than on an empty Home.
  const nothing = draft.shown !== null && draft.shown.length > 0 && draft.shown.every((id) => !cities.find((entry) => entry.id === id)?.shops);
  const shopsLabel = ({ shops }: City) => (shops === 0 ? t("city.noShops") : shops === 1 ? t("city.shopsOne") : t("city.shopsMany", { count: shops }));
  const row = "flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 py-2 text-start text-[15px] hover:bg-surface-muted";

  return (
    <Dialog
      open={request !== null}
      title={several ? t("city.title") : t("city.deliveryTitle")}
      onClose={close}
      footer={
        several ? (
          <>
            {nothing && (
              <p role="status" className="mb-2.5 text-[13.5px] leading-snug text-foreground-muted">
                {t("city.noneHere")}
              </p>
            )}
            <p className="mb-3 flex min-h-6 items-center gap-2.5 text-[14px] text-foreground">
              <TruckIcon size={18} className="shrink-0 text-mark" />
              <span className="flex-1">{t("city.ordersGoTo", { city: nameOf(draft.city) })}</span>
              {(!draft.shown || draft.shown.length > 1) && (
                <button type="button" onClick={() => change(true)} aria-label={t("product.chooseThere")} className={`py-1 ${TEXT_LINK}`}>
                  {t("product.changeCity")}
                </button>
              )}
            </p>
            <button
              type="button"
              disabled={!ready}
              onClick={() => {
                setArea(draft);
                close();
              }}
              className={`${PRIMARY} w-full`}>
              {label}
            </button>
          </>
        ) : undefined
      }>
      <div ref={list}>
        {changing && (
          <button type="button" onClick={() => change(false)} className={`mb-2 flex items-center gap-1.5 py-1 text-[14px] ${TEXT_LINK}`}>
            <ArrowRightIcon size={15} className="rotate-180 rtl:rotate-0" />
            {t("city.back")}
          </button>
        )}
        <p className="text-[14px] text-foreground-muted">{several ? t("city.subtitle") : changing || !isOneCity(area) ? t("city.deliverySubtitle") : t("city.deliveryOnlySubtitle")}</p>
        {(!only || only.length > 8) && (
          <label className="relative mt-4 block">
            <SearchIcon size={18} className="pointer-events-none absolute inset-y-0 start-4 my-auto text-foreground-muted" />
            <input type="search" autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("city.search")} aria-label={t("city.search")} className={`${FIELD} ps-11`} />
          </label>
        )}
        {several && !plain(query) && (
          <div className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            <button type="button" disabled={locating} onClick={() => void locate()} className={`${row} font-semibold text-heading`}>
              <span className="flex w-[22px] justify-center">
                <MapPinIcon size={19} className="text-mark" />
              </span>
              <span aria-live="polite">{locating ? t("explore.locating") : t("city.locate")}</span>
            </button>
            {located && located.status !== "found" && (
              <p role="status" className="px-4 py-3 text-[14px] leading-snug text-foreground">
                {locationMessage(located)}
              </p>
            )}
            <Tick label={t("city.all")} note={t("city.allHint")} checked={!draft.shown} onChange={() => edit(draft.shown ? everyCity(draft) : onlyCity(draft.city ?? cities[0]?.id ?? ""))} className={row} />
          </div>
        )}
        <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {listed.map((entry) => (
            <li key={entry.id}>
              {several ? (
                <Tick label={entry.name} note={shopsLabel(entry)} checked={draft.shown?.includes(entry.id) ?? false} onChange={() => edit(toggleCity(draft, entry.id))} className={row} />
              ) : (
                <button type="button" aria-current={entry.id === current} onClick={() => pickOne(entry.id)} className={`${row} ${entry.id === current ? "font-semibold text-heading" : ""}`}>
                  <span className="flex-1">{entry.name}</span>
                  <span className="text-[13px] font-normal text-foreground-muted">{shopsLabel(entry)}</span>
                  <span className="w-[18px]">{entry.id === current && <CheckIcon size={18} className="text-mark" />}</span>
                </button>
              )}
            </li>
          ))}
          {listed.length === 0 && <li className="p-4 text-[14px] text-foreground-muted">{t("city.noMatch", { query: query.trim() })}</li>}
        </ul>
      </div>
    </Dialog>
  );
}

function Tick({ label, note, checked, onChange, className }: { label: string; note: string; checked: boolean; onChange: () => void; className: string }) {
  return (
    <label className={`${className} ${checked ? "font-semibold text-heading" : ""}`}>
      <input type="checkbox" checked={checked} onChange={onChange} className="size-[22px] shrink-0 cursor-pointer accent-brand" />
      <span className="shrink-0 grow">{label}</span>
      <span className="text-end text-[13px] font-normal text-foreground-muted">{note}</span>
    </label>
  );
}
