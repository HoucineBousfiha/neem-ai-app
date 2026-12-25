"use client";

import { useEffect, useRef, useState } from "react";

import { ChevronDownIcon } from "@/components/icons";

import { useMarket } from "./context";

/**
 * A row that scrolls sideways: by finger or trackpad, and with arrows for a mouse. An arrow shows
 * only while there is more on its side. `outer` places the whole row (margins there keep the arrows
 * at its real edge).
 */
export function Scroller({ children, className = "", outer = "", arrows = "md" }: { children: React.ReactNode; className?: string; outer?: string; arrows?: "sm" | "md" }) {
  const { web } = useMarket();
  const row = useRef<HTMLDivElement>(null);
  const shown = useRef<string | null>(null);
  const [more, setMore] = useState({ back: false, forward: false });

  useEffect(() => {
    const element = row.current;
    if (!element) return;
    const look = () => {
      // In Arabic the offsets run below zero: the distance from the start is what counts.
      const from = Math.abs(element.scrollLeft);
      const back = from > 4;
      const forward = from + element.clientWidth < element.scrollWidth - 4;
      setMore((was) => (was.back === back && was.forward === forward ? was : { back, forward }));
    };
    // The chosen entry is never left half hidden under an arrow (the row moves, the page doesn't).
    // Only when the choice changes: a row someone scrolled stays where they left it.
    const chosen = element.querySelector('[aria-current="page"], [aria-pressed="true"]');
    const name = chosen?.textContent ?? null;
    if (chosen && name !== shown.current) {
      const [around, own] = [element.getBoundingClientRect(), chosen.getBoundingClientRect()];
      if (own.left < around.left + 56 || own.right > around.right - 56) element.scrollLeft += own.left + own.width / 2 - (around.left + around.width / 2);
    }
    shown.current = name;
    look();
    const sizes = new ResizeObserver(look);
    sizes.observe(element);
    element.addEventListener("scroll", look, { passive: true });
    return () => {
      sizes.disconnect();
      element.removeEventListener("scroll", look);
    };
  }, [children]);

  const go = (way: 1 | -1) => {
    const element = row.current!;
    const reading = getComputedStyle(element).direction === "rtl" ? -1 : 1;
    element.scrollBy({ left: way * reading * element.clientWidth * 0.8, behavior: "smooth" });
  };
  // Over cards a round button; in a row of words the edge fades into the page, so no word is half covered.
  const arrow =
    arrows === "md"
      ? "absolute top-1/2 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface text-heading shadow-[0_4px_14px_rgb(0_0_0/0.12)] hover:border-mark hover:bg-highlight pointer-fine:flex"
      : "absolute inset-y-0 z-10 hidden w-14 items-center text-heading from-canvas from-55% to-transparent hover:text-mark pointer-fine:flex";
  return (
    <div className={`relative min-w-0 ${outer}`}>
      <div ref={row} className={`no-scrollbar flex overflow-x-auto ${className}`}>
        {children}
      </div>
      {more.back && (
        <button type="button" tabIndex={-1} aria-label={web("back")} onClick={() => go(-1)} className={`${arrow} ${arrows === "md" ? "-start-3" : "start-0 justify-start bg-linear-to-r rtl:bg-linear-to-l"}`}>
          <ChevronDownIcon size={18} className="rotate-90 rtl:-rotate-90" />
        </button>
      )}
      {more.forward && (
        <button type="button" tabIndex={-1} aria-label={web("forward")} onClick={() => go(1)} className={`${arrow} ${arrows === "md" ? "-end-3" : "end-0 justify-end bg-linear-to-l rtl:bg-linear-to-r"}`}>
          <ChevronDownIcon size={18} className="-rotate-90 rtl:rotate-90" />
        </button>
      )}
    </div>
  );
}
