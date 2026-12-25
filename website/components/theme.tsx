"use client";

import { useEffect, useSyncExternalStore } from "react";

import { THEME_KEY } from "@/lib/head-scripts";
import { dirOf } from "@/lib/i18n";

import { MonitorIcon, MoonIcon, SunIcon } from "./icons";
import { useLocale } from "./locale";

// Light, Dark or System, like the app's Appearance setting. The choice is kept in localStorage;
// themeScript (lib/head-scripts.ts) applies it before the first paint.
type Theme = "system" | "light" | "dark";
const KEY = THEME_KEY;

function apply(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.dataset.theme = theme;
}

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const read = (): Theme => (document.documentElement.dataset.theme as Theme | undefined) ?? "system";

function setTheme(theme: Theme) {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  apply(theme);
  listeners.forEach((l) => l());
}

export const THEME_OPTIONS: { value: Theme; Icon: typeof SunIcon }[] = [
  { value: "system", Icon: MonitorIcon },
  { value: "light", Icon: SunIcon },
  { value: "dark", Icon: MoonIcon },
];

/** The chosen appearance, and the way to change it. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, read, () => "system" as Theme);

  // On System, follow the device when it switches between light and dark.
  useEffect(() => {
    if (theme !== "system") return;
    const media = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply("system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [theme]);
  return { theme, setTheme };
}

/** Segmented glass control: System · Light · Dark. The options share the track equally (it may stretch
 * to full width, as in the mobile menu), so the pill, a third of the track, always lines up. */
export function ThemeSwitcher() {
  const { locale, t } = useLocale();
  // The pill slides toward the end edge: leftward in Arabic.
  const step = dirOf(locale) === "rtl" ? -100 : 100;
  const { theme, setTheme } = useTheme();
  const index = THEME_OPTIONS.findIndex((o) => o.value === theme);

  return (
    <div role="radiogroup" aria-label={t.theme.appearance} className="glass-lite relative flex rounded-full p-1">
      <span
        aria-hidden="true"
        className="btn-primary absolute top-1 bottom-1 start-1 w-[calc((100%-8px)/3)] rounded-full transition-transform duration-500 ease-[cubic-bezier(0.34,1.4,0.5,1)]"
        style={{ transform: `translateX(${index * step}%)` }}
      />
      {THEME_OPTIONS.map(({ value, Icon }) => {
        const selected = value === theme;
        return (
          <button
            key={value}
            role="radio"
            aria-checked={selected}
            onClick={() => setTheme(value)}
            className={`relative z-10 flex min-w-[84px] flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-[12px] font-medium transition-colors ${
              selected ? "text-on-brand" : "text-foreground-muted hover:text-heading"
            }`}>
            <Icon size={14} />
            {t.theme[value]}
          </button>
        );
      })}
    </div>
  );
}
