"use client";

import Link from "next/link";
import { useId } from "react";

import { MARK, MARK_SMALL } from "@neem/components/brand/neem-mark-paths";

import { useLocale } from "./locale";

// Under 48 px the small cut: wider gaps and midribs, so the parts stay apart (as in the app).
const SMALL = 48;

type Tone = "auto" | "light" | "reversed";
const token = (name: string) => `var(--neem-mark-${name})`;
// "auto" follows the theme. The fixed ones are the app's light and dark mark colors
// (src/theme/palette.ts), for surfaces that don't change with it.
const COLORS: Record<Tone, { bottle: string; leaf: [string, string]; moon: [string, string]; gold: [string, string] }> = {
  auto: {
    bottle: token("bottle"),
    leaf: [token("leaf-hi"), token("leaf-lo")],
    moon: [token("moon-hi"), token("moon-lo")],
    gold: [token("gold-hi"), token("gold-lo")],
  },
  light: { bottle: "#0B3A24", leaf: ["#86BF74", "#1F6B40"], moon: ["#2E7A45", "#0B3A24"], gold: ["#E2C27A", "#A07E36"] },
  reversed: { bottle: "#F5EEDC", leaf: ["#BFE0A2", "#4E9A5C"], moon: ["#C9E4AE", "#7DB874"], gold: ["#F3E2B0", "#CFAE62"] },
};

type MarkProps = {
  size?: number;
  tone?: Tone;
  /** The Neem Plus symbol: a gold crescent and a gold plus sign. */
  plus?: boolean;
  /** Where it stands inside another drawing. */
  x?: number;
  y?: number;
};

/**
 * The Neem mark, the same as the app's (src/components/brand/neem-mark.tsx): a dropper and a pump
 * bottle held by neem leaves under a crescent. Its shapes are copied from the app by
 * `npm run web:sync`.
 */
export function NeemMark({ size = 36, tone = "auto", plus = false, x, y }: MarkProps) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const colors = COLORS[tone];
  const paths = size < SMALL ? MARK_SMALL : MARK;
  const [moonHi, moonLo] = plus ? colors.gold : colors.moon;
  const leaf = `url(#leaf-${id})`;
  const moon = `url(#moon-${id})`;
  return (
    <svg x={x} y={y} width={size} height={size} viewBox="8 8 240 240" aria-hidden="true">
      <defs>
        <linearGradient id={`leaf-${id}`} x1="40" y1="90" x2="200" y2="250" gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: colors.leaf[0] }} />
          <stop offset="1" style={{ stopColor: colors.leaf[1] }} />
        </linearGradient>
        <linearGradient id={`moon-${id}`} x1="40" y1="20" x2="200" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: moonHi }} />
          <stop offset="1" style={{ stopColor: moonLo }} />
        </linearGradient>
      </defs>
      <path d={paths.crescent} fill={moon} />
      <path d={paths.dropper} fill={colors.bottle} />
      <path d={paths.pump} fill={colors.bottle} />
      <path d={paths.upper} fill={leaf} />
      <path d={paths.lower} fill={leaf} />
      <path d={paths.big} fill={leaf} />
      {plus && <path d={paths.plus} fill={moon} />}
    </svg>
  );
}

/** The mark, "NEEM" and the tagline, as in the app's BrandLockup. It never mirrors: mark, then word. */
export function BrandLockup({ size = "md" }: { size?: "sm" | "md" }) {
  const { t, href, locale } = useLocale();
  const sm = size === "sm";
  return (
    <Link href={href("/")} dir="ltr" className="flex w-fit items-center gap-2.5" aria-label={t.brand.home}>
      <NeemMark size={sm ? 36 : 46} />
      <span className="flex flex-col leading-none">
        <Wordmark className={sm ? "text-[21px]" : "text-[27px]"} />
        <span
          // Letter-spacing would break the joins between Arabic letters.
          className={`mt-1 font-sans font-medium whitespace-nowrap uppercase text-tagline ${locale === "ar" ? "" : "tracking-[0.14em]"} ${sm ? "text-[8px]" : "text-[9.5px]"}`}>
          {t.brand.tagline}
        </span>
      </span>
    </Link>
  );
}

/** The name as the logo writes it: Playfair capitals, set wide. */
export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`font-display font-semibold tracking-[0.07em] text-wordmark ${className}`}>NEEM</span>;
}
