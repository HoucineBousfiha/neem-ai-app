"use client";

import { useState } from "react";

import { CheckIcon, SearchIcon } from "@/components/icons";

import { useMarket } from "./context";
import { Dialog } from "./dialog";
import { FIELD } from "./parts";

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The city to deliver to: prices, shops and delivery follow it on every page. */
export function CityDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, cities, city, setCity } = useMarket();
  const [query, setQuery] = useState("");
  const found = cities.filter((entry) => plain(entry.name).includes(plain(query.trim())) || entry.id.includes(plain(query.trim())));
  return (
    <Dialog
      open={open}
      title={t("city.title")}
      onClose={() => {
        setQuery("");
        onClose();
      }}>
      <p className="text-[14px] text-foreground-muted">{t("city.subtitle")}</p>
      <label className="relative mt-4 block">
        <SearchIcon size={18} className="pointer-events-none absolute inset-y-0 start-4 my-auto text-foreground-muted" />
        <input type="search" autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("city.search")} aria-label={t("city.search")} className={`${FIELD} ps-11`} />
      </label>
      <ul className="mt-3 overflow-hidden rounded-xl border border-line bg-surface">
        {found.map((entry) => (
          <li key={entry.id} className="border-b border-line last:border-b-0">
            <button
              type="button"
              aria-current={entry.id === city}
              onClick={() => {
                setQuery("");
                setCity(entry.id);
              }}
              className={`flex min-h-12 w-full items-center justify-between gap-3 px-4 text-start text-[15px] hover:bg-surface-muted ${entry.id === city ? "font-semibold text-heading" : ""}`}>
              {entry.name}
              {entry.id === city && <CheckIcon size={18} className="text-mark" />}
            </button>
          </li>
        ))}
        {found.length === 0 && <li className="p-4 text-[14px] text-foreground-muted">{t("city.noMatch", { query })}</li>}
      </ul>
    </Dialog>
  );
}
