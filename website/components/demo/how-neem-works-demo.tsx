"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";

import { buildDemoHtml } from "./demo-html";
import { DEMO_STRINGS_EN } from "./demo-strings-en";

// Dark mode follows the `dark` class on <html> (components/theme.tsx).
function subscribeTheme(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}
const readDark = () => document.documentElement.classList.contains("dark");
// null on the server: the frame is only drawn once the theme is known, so it loads once.
const readDarkOnServer = () => null;

/**
 * The app's animated "How Neem works" tour (the same page the app shows), in a sandboxed frame.
 * It waits until it is scrolled into view to start, and pauses when it leaves.
 */
export function HowNeemWorksDemo({ className = "" }: { className?: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const dark = useSyncExternalStore(subscribeTheme, readDark, readDarkOnServer);

  const html = useMemo(
    () =>
      dark === null
        ? null
        : buildDemoHtml({ strings: DEMO_STRINGS_EN, dark, rtl: false, lang: "en", insets: { top: 20, bottom: 20 }, autoplay: false }),
    [dark],
  );

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    let visible = false;
    const post = () => el.contentWindow?.postMessage(visible ? "neem-demo:play" : "neem-demo:pause", "*");
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        post();
      },
      { threshold: 0.45 },
    );
    observer.observe(el);
    // A new theme reloads the frame: tell it again whether to play.
    el.addEventListener("load", post);
    return () => {
      observer.disconnect();
      el.removeEventListener("load", post);
    };
  }, [html]);

  return (
    <div className={`overflow-hidden rounded-[30px] bg-surface-muted ring-1 ring-line ${className}`}>
      {html && (
        <iframe
          ref={frame}
          title="How Neem works: an animated tour of the app's six steps"
          srcDoc={html}
          sandbox="allow-scripts"
          loading="lazy"
          className="block h-full w-full border-0"
        />
      )}
    </div>
  );
}
