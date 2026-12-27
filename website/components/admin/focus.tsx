"use client";

import { skinConcerns } from "@/lib/i18n/app/en";
import { catalogFocus } from "@neem/lib/simulation-focus";
import { PROFILE_CONCERNS } from "@neem/lib/skin-concerns";

import { labelClass, Pill } from "./ui";

export const concernName = (concern: string) => (skinConcerns as Record<string, string>)[concern] ?? concern;

const WHY = {
  stated: "This is what the product is made for.",
  ingredient: "Guessed from its ingredients or its name: choose what it is for to be sure.",
  category: "Guessed from its category only: choose what it is for to be sure.",
};

/**
 * What buyers will see if this product is simulated (PLAN.md 7.15), worked out with the same rules
 * as the app: the concerns it asks about, and the only part of the face that changes.
 */
export function SimulationShows({ hint, ...product }: { name: string; categoryId: string; ingredients: string[]; concerns: string[]; hint: string }) {
  const focus = catalogFocus(product);
  const basis = focus?.concerns[0].basis;
  return (
    <div className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface-muted px-3.5 py-3">
      <span className="flex flex-wrap items-center gap-2 text-[13.5px] font-medium text-heading">
        The simulation will show
        {!focus ? <Pill tone="bad">Nothing in particular</Pill> : basis !== "stated" && <Pill tone="warn">To check</Pill>}
      </span>
      {focus && basis ? (
        <p className="text-[13.5px] text-foreground">
          {focus.concerns.map((item) => concernName(item.concern)).join(", ")}
          {focus.zone === "eyes" && ", around the eyes only"}.<span className="block text-[13px] text-foreground-muted">{WHY[basis]}</span>
        </p>
      ) : (
        <p className="text-[13px] text-foreground-muted">Nothing says what this product is for, so buyers would have to describe their whole skin first. {hint}</p>
      )}
    </div>
  );
}

/** What the product is for. The first four that fit are what its simulation asks about. */
export function ConcernPicker({ value, onChange }: { value: string[]; onChange: (value: string[]) => void }) {
  return (
    <div role="group" aria-label="What is it for?" className="flex flex-col gap-1.5">
      <span className={labelClass}>What is it for? (only what the pack says)</span>
      <div className="flex flex-wrap gap-1.5">
        {PROFILE_CONCERNS.map((concern) => {
          const on = value.includes(concern);
          return (
            <button
              key={concern}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((item) => item !== concern) : [...value, concern])}
              className={`cursor-pointer rounded-full border px-3 py-1.5 text-[13px] font-medium ${on ? "border-mark bg-surface text-heading shadow-sm" : "border-line bg-surface-muted text-foreground-muted hover:text-heading"}`}>
              {concernName(concern)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
