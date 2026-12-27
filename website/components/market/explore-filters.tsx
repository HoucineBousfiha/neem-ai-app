"use client";

import { formatMad, toMad } from "@neem/marketplace";
import type { SearchFacets } from "@neem/lib/server/marketplace/search-read";
import { useEffect, useId, useRef, useState } from "react";

import { ChevronDownIcon, DealFlame, SparklesIcon } from "@/components/icons";
import { type ListKey, PRICE_CEILINGS, toggled, withParam } from "@/lib/market/filters";

import { useMarket } from "./context";
import { FIELD } from "./parts";

/** Round prices without their ",00": the handles and the shortcuts move in whole dirhams. */
const whole = (centimes: number, locale: Parameters<typeof formatMad>[1]) => formatMad(centimes, locale).replace(/[.,]00(?!\d)/, "");

const SHOWN = 5;
/** A list longer than this gets a field to find a name in it. */
const LONG = 9;

type Choice = { value: string; label: string; count: number };
type Props = { facets: SearchFacets; params: URLSearchParams; go: (next: URLSearchParams) => void };

/** What each list filter offers, in the order people use them. */
function useLists({ facets, params }: Pick<Props, "facets" | "params">) {
  const { t, concern } = useMarket();
  const lists: { key: ListKey; title: string; choices: Choice[] }[] = [
    { key: "concern", title: t("explore.concernTitle"), choices: facets.concerns.map((entry) => ({ value: entry.id, label: concern(entry.id), count: entry.count })) },
    { key: "brand", title: t("explore.brandTitle"), choices: facets.brands.map((entry) => ({ value: entry.slug, label: entry.name, count: entry.count })) },
    { key: "shop", title: t("explore.shopTitle"), choices: facets.shops.map((entry) => ({ value: entry.slug, label: entry.name, count: entry.count })) },
    { key: "ingredient", title: t("explore.ingredientTitle"), choices: facets.ingredients.map((entry) => ({ value: entry.name, label: entry.name, count: entry.count })) },
  ];
  // One choice alone narrows nothing: that list isn't shown, unless something in it is on.
  return lists.filter((list) => list.choices.length > 1 || params.has(list.key));
}

/**
 * Every filter in one column: beside the results on a computer, in a sheet on a phone. Each choice
 * says how many products it would leave, and one that would leave none can't be picked. The first
 * list is open; the others open with a press, and stay open while something in them is on.
 */
export function ExploreFilters({ facets, params, go }: Props) {
  const { t } = useMarket();
  const lists = useLists({ facets, params });
  const toggle = (key: "deal" | "sim") => (on: boolean) => go(withParam(params, { [key]: on ? "1" : null }));
  const priced = slides(facets, params) || ceilingsFor(facets, params).length > 0;
  return (
    <div className="divide-y divide-line [&>*]:py-3.5 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
      <div role="group" aria-label={t("explore.showOnlyTitle")}>
        <Check label={t("explore.deals")} icon={<DealFlame size={18} />} count={facets.deals} checked={params.get("deal") === "1"} onChange={toggle("deal")} />
        <Check label={t("explore.canSimulate")} icon={<SparklesIcon size={18} className="shrink-0 text-mark" />} count={facets.simulatable} checked={params.get("sim") === "1"} onChange={toggle("sim")} />
      </div>
      {priced && (
        <Group title={t("explore.priceTitle")}>
          <PriceChoices facets={facets} params={params} go={go} />
        </Group>
      )}
      {/* Without words, the category row at the top of the page already does this. */}
      {params.get("q") && facets.categories.length > 1 && (
        <Group title={t("explore.categoryTitle")}>
          <CategoryChoices facets={facets} params={params} go={go} />
        </Group>
      )}
      {lists.map(({ key, title, choices }, index) => (
        <Choices key={key} title={title} choices={choices} chosen={params.getAll(key)} first={index === 0} onToggle={(value) => go(toggled(params, key, value))} />
      ))}
    </div>
  );
}

function CategoryChoices({ facets, params, go }: Props) {
  const { t, categories } = useMarket();
  const category = params.get("category");
  const counts = new Map(facets.categories.map((entry) => [entry.id, entry.count]));
  return (
    <>
      <Check radio label={t("explore.allCategories")} checked={!category} onChange={() => go(withParam(params, { category: null }))} />
      {categories
        .filter((entry) => counts.has(entry.id) || entry.id === category)
        .map((entry) => (
          <Check key={entry.id} radio label={entry.name} count={counts.get(entry.id) ?? 0} checked={category === entry.id} onChange={() => go(withParam(params, { category: entry.id }))} />
        ))}
    </>
  );
}

/** Ceilings that leave something out and something in, and the one that is on. */
const ceilingsFor = ({ price }: SearchFacets, params: URLSearchParams) => PRICE_CEILINGS.filter((ceiling) => params.get("max") === String(ceiling) || (price && ceiling >= price.min && ceiling < price.max));

/** Whether there is a range to choose in, and the chosen one is inside it (a kept link may ask for prices nothing has). */
const slides = ({ price }: SearchFacets, params: URLSearchParams) =>
  price !== null && price.max > price.min && Number(params.get("min") ?? 0) < price.max && Number(params.get("max") ?? Infinity) > price.min;

/** Where the prices are, a line with two handles under them, and quick ceilings. */
function PriceChoices({ facets, params, go }: Props) {
  const { t, locale } = useMarket();
  const max = params.get("max");
  const min = params.get("min");
  const { price, histogram } = facets;
  const ceilings = ceilingsFor(facets, params);
  return (
    <>
      {price && slides(facets, params) && (
        <PriceSlider key={`${min}-${max}-${price.min}-${price.max}`} bounds={price} histogram={histogram} min={min} max={max} onApply={(from, to) => go(withParam(params, { min: from, max: to }))} />
      )}
      {ceilings.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {ceilings.map((ceiling) => {
            const on = !min && max === String(ceiling);
            return (
              <button key={ceiling} type="button" aria-pressed={on} onClick={() => go(withParam(params, { min: null, max: on ? null : String(ceiling) }))} className={`h-9 rounded-full border px-3 text-[13px] ${on ? "border-mark bg-highlight font-semibold text-heading" : "border-line text-heading hover:border-mark/60 hover:bg-surface-muted"}`}>
                {t("explore.under", { price: whole(ceiling, locale) })}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

/** In whole dirhams. The results follow once a handle is let go; at an end, that side has no limit. */
function PriceSlider({ bounds, histogram, min, max, onApply }: { bounds: { min: number; max: number }; histogram: number[]; min: string | null; max: string | null; onApply: (min: string | null, max: string | null) => void }) {
  const { t, locale } = useMarket();
  const low = Math.floor(toMad(bounds.min));
  const high = Math.ceil(toMad(bounds.max));
  const within = (value: number) => Math.min(high, Math.max(low, value));
  const [from, setFrom] = useState(min ? within(toMad(Number(min))) : low);
  const [to, setTo] = useState(max ? within(toMad(Number(max))) : high);
  const box = useRef<HTMLDivElement>(null);
  // The browser's own "change" comes when the handle is let go (React's comes at every step).
  useEffect(() => {
    const element = box.current;
    const apply = () => onApply(from <= low ? null : String(from * 100), to >= high ? null : String(to * 100));
    element?.addEventListener("change", apply);
    return () => element?.removeEventListener("change", apply);
  }, [from, to, low, high, onApply]);
  const most = Math.max(...histogram, 1);
  const at = (value: number) => ((value - low) / (high - low)) * 100;
  const money = (value: number) => whole(value * 100, locale);
  return (
    <div>
      <p className="flex justify-between text-[14px] font-medium text-heading tabular-nums">
        <span>{money(from)}</span>
        <span>{money(to)}</span>
      </p>
      {/* The bars stand over the line the handles' middles travel on. */}
      <div aria-hidden className="mx-3 mt-2 flex h-10 items-end gap-[2px]">
        {histogram.map((count, index) => {
          const start = (index / histogram.length) * 100;
          const inside = start + 100 / histogram.length > at(from) && start < at(to);
          return <span key={index} className={`flex-1 rounded-t-[2px] ${inside ? "bg-mark/45" : "bg-line"}`} style={{ height: count === 0 ? 0 : `${Math.max(18, (count / most) * 100)}%` }} />;
        })}
      </div>
      <div ref={box} className="relative h-7">
        <div aria-hidden className="absolute inset-x-3 top-3 h-1 rounded-full bg-line">
          <div className="absolute inset-y-0 rounded-full bg-mark" style={{ insetInlineStart: `${at(from)}%`, insetInlineEnd: `${100 - at(to)}%` }} />
        </div>
        <input
          type="range"
          min={low}
          max={high}
          value={from}
          onChange={(event) => setFrom(Math.min(Number(event.target.value), to - 1))}
          aria-label={t("explore.minPrice")}
          aria-valuetext={money(from)}
          // Both at the far end: this one must stay reachable.
          className={`price-handle ${at(from) > 50 ? "z-10" : ""}`}
        />
        <input type="range" min={low} max={high} value={to} onChange={(event) => setTo(Math.max(Number(event.target.value), from + 1))} aria-label={t("explore.maxPrice")} aria-valuetext={money(to)} className="price-handle" />
      </div>
    </div>
  );
}

export function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={title}>
      <h2 className="mb-2 text-[15px] font-semibold text-heading">{title}</h2>
      {children}
    </div>
  );
}

export function Check({ label, icon, count, checked, radio = false, onChange }: { label: string; icon?: React.ReactNode; count?: number; checked: boolean; radio?: boolean; onChange: (on: boolean) => void }) {
  const none = count === 0 && !checked;
  return (
    <label className={`flex min-h-10 items-center gap-3 text-[14.5px] ${none ? "cursor-default text-foreground-muted opacity-60" : "cursor-pointer text-foreground hover:text-heading"}`}>
      <input type={radio ? "radio" : "checkbox"} checked={checked} disabled={none} onChange={(event) => onChange(event.target.checked)} className="size-[18px] shrink-0 rounded-full accent-[var(--brand)] outline-offset-1" />
      <span className={`flex min-w-0 flex-1 items-center gap-2 ${checked ? "font-semibold text-heading" : ""}`}>
        {icon}
        <bdi className="truncate">{label}</bdi>
      </span>
      {count !== undefined && <span className="text-[13px] text-foreground-muted tabular-nums">{count}</span>}
    </label>
  );
}

function Choices({ title, choices, chosen, first, onToggle }: { title: string; choices: Choice[]; chosen: string[]; first: boolean; onToggle: (value: string) => void }) {
  const { t, web } = useMarket();
  const [pressed, setPressed] = useState<boolean | null>(null);
  const [all, setAll] = useState(false);
  const [find, setFind] = useState("");
  const id = useId();
  const open = pressed ?? (first || chosen.length > 0);
  const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  // The first few, and whatever is chosen, so nothing that is on hides.
  const shown = all ? choices.filter((choice) => plain(choice.label).includes(plain(find.trim()))) : choices.filter((choice, index) => index < SHOWN || chosen.includes(choice.value));
  return (
    <div role="group" aria-label={title}>
      <h2>
        <button type="button" aria-expanded={open} aria-controls={id} aria-label={chosen.length > 0 ? web("chosen", { name: title, count: chosen.length }) : undefined} onClick={() => setPressed(!open)} className="flex min-h-8 w-full items-center gap-2 text-start text-[15px] font-semibold text-heading hover:text-mark">
          {title}
          {chosen.length > 0 && <span className="flex size-5 items-center justify-center rounded-full bg-brand text-[11.5px] text-on-brand">{chosen.length}</span>}
          <ChevronDownIcon size={16} className={`ms-auto shrink-0 ${open ? "rotate-180" : ""}`} />
        </button>
      </h2>
      {open && (
        <div id={id} className="mt-1">
          {all && choices.length > LONG && <input type="search" value={find} onChange={(event) => setFind(event.target.value)} placeholder={web("findIn", { name: title })} aria-label={web("findIn", { name: title })} className={`${FIELD} mb-1.5 h-11 w-full px-3.5`} />}
          {shown.map((choice) => (
            <Check key={choice.value} label={choice.label} count={choice.count} checked={chosen.includes(choice.value)} onChange={() => onToggle(choice.value)} />
          ))}
          {choices.length > SHOWN && (
            <button
              type="button"
              aria-expanded={all}
              onClick={() => {
                setAll(!all);
                setFind("");
              }}
              className="h-10 text-[14px] font-semibold text-mark">
              {all ? t("product.showLess") : t("product.showAll", { count: choices.length })}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
