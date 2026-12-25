"use client";

import { useState } from "react";

import { useMarket } from "./context";
import { Dialog } from "./dialog";
import { TEXT_LINK } from "./parts";

/** Every city the shop delivers to, with its price and time, behind one line. */
export function ShopCities({ label, zones }: { label: string; zones: { id: string; name: string; terms: string }[] }) {
  const { city } = useMarket();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`min-h-10 text-[14px] ${TEXT_LINK}`}>
        {label}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={label}>
        <ul className="-my-2 divide-y divide-line text-[15px]">
          {zones.map((zone) => (
            <li key={zone.id} className={`flex justify-between gap-4 py-3 ${zone.id === city ? "font-semibold text-heading" : "text-foreground"}`}>
              <span>{zone.name}</span>
              <span className="text-end">{zone.terms}</span>
            </li>
          ))}
        </ul>
      </Dialog>
    </>
  );
}
