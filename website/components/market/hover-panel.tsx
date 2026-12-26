"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Long enough that crossing the header on the way elsewhere opens nothing, and that a shaky path from
// the button to its panel doesn't close it.
const OPEN_AFTER_MS = 200;
const CLOSE_AFTER_MS = 300;

/**
 * A panel under a header item, opened by resting the mouse on it. Closes when the mouse leaves, with
 * Escape, or on a press elsewhere. Touch and keyboard use the item itself.
 */
export function useHoverPanel() {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const box = useRef<HTMLDivElement>(null);
  const later = (next: boolean) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(next), next ? OPEN_AFTER_MS : CLOSE_AFTER_MS);
  };
  const set = useCallback((next: boolean) => {
    clearTimeout(timer.current);
    setOpen(next);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  useCloseOutside(open, box, set);
  return {
    open,
    setOpen: set,
    /** On the element holding both the item and its panel. */
    area: {
      ref: box,
      onPointerEnter: (event: React.PointerEvent) => event.pointerType === "mouse" && later(true),
      onPointerLeave: (event: React.PointerEvent) => event.pointerType === "mouse" && later(false),
    },
  };
}

/** Closes what is open with Escape, a press elsewhere, or the focus leaving it. */
export function useCloseOutside(open: boolean, box: React.RefObject<HTMLDivElement | null>, set: (open: boolean) => void) {
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => event.key === "Escape" && set(false);
    const outside = (event: Event) => !box.current?.contains(event.target as Node) && set(false);
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open, box, set]);
}

export const PANEL = "absolute top-full z-50 mt-1.5 rounded-2xl border border-line bg-surface shadow-[0_20px_50px_rgb(0_0_0/0.16)]";
