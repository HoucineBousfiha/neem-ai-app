"use client";

import { MinusIcon, PlusIcon } from "@/components/icons";

import { useMarket } from "./context";

/** Minus, how many, plus. Going under one removes the line where that is allowed (`min` 0). */
export function Quantity({ value, min = 1, max, onChange, name }: { value: number; min?: number; max: number; onChange: (value: number) => void; name: string }) {
  const { t } = useMarket();
  const button = "flex size-11 items-center justify-center rounded-full text-heading hover:bg-highlight hover:text-mark active:brightness-95 disabled:pointer-events-none disabled:opacity-35";
  return (
    <div role="group" aria-label={name} className="inline-flex items-center rounded-full border border-line bg-surface">
      <button type="button" className={button} disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={value - 1 === 0 ? t("cart.remove") : t("cart.decrease")}>
        <MinusIcon size={16} />
      </button>
      <span aria-live="polite" aria-label={t("cart.quantity", { count: value })} className="min-w-7 text-center text-[15px] font-semibold text-heading tabular-nums">
        {value}
      </span>
      <button type="button" className={button} disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={t("cart.increase")}>
        <PlusIcon size={16} />
      </button>
    </div>
  );
}
