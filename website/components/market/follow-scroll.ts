"use client";

import { useEffect, useRef } from "react";

import { barHeight } from "./home-feed";

const GAP = 16;

/**
 * For a sticky column that may be taller than the window: it scrolls with the page until its end
 * (or its start, going up) shows, then stays. So all of it can be reached from anywhere in a long
 * list, without a second scrollbar.
 */
export function useFollowScroll<E extends HTMLElement = HTMLElement>() {
  const ref = useRef<E>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let last = window.scrollY;
    let top = Infinity;
    const place = () => {
      const highest = barHeight(document.documentElement) + GAP;
      const lowest = Math.min(highest, window.innerHeight - element.offsetHeight - GAP);
      top = Math.min(highest, Math.max(lowest, top - (window.scrollY - last)));
      last = window.scrollY;
      element.style.top = `${top}px`;
    };
    place();
    const size = new ResizeObserver(place);
    size.observe(element);
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      size.disconnect();
      window.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, []);
  return ref;
}
