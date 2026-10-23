"use client";

import Link from "next/link";
import { useId } from "react";

import { useLocale } from "./locale";

// Same geometry as the app's NeemMark (src/components/brand/neem-mark.tsx): two forms, skin and
// product, meeting around a neem leaf. Colors come from CSS variables, so it follows the theme.
const FORM = "M-17-13C-8-13-6-7.5 0-7.5C6-7.5 8-13 17-13A13 13 0 0 1 17 13C8 13 6 7.5 0 7.5C-6 7.5-8 13-17 13A13 13 0 0 1-17-13Z";
const LEAF = "M44 85C33 64 48 43 80 35C79 62 65 79 44 85Z";
const VEIN = "M47.5 80C51.5 63 60 51 73 41.5";

export function NeemMark({ size = 36, reversed = false }: { size?: number; reversed?: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const small = size < 48;
  const front = reversed ? "#F5EEDC" : "var(--logo-front)";
  const back = reversed ? "#B9CC9F" : "var(--logo-back)";
  return (
    <svg width={size} height={size} viewBox="16 17 86 86" aria-hidden="true">
      <mask id={`gap-${id}`} maskUnits="userSpaceOnUse" x={-20} y={-20} width={160} height={160}>
        <rect x={-20} y={-20} width={160} height={160} fill="#fff" />
        <path d={LEAF} fill="#000" stroke="#000" strokeWidth={small ? 7 : 6} strokeLinejoin="round" />
      </mask>
      <g mask={`url(#gap-${id})`}>
        <path transform="translate(73 71) rotate(-42) scale(1.08)" d={FORM} fill={back} />
        <path transform="translate(47 49) rotate(-42) scale(1.08)" d={FORM} fill={front} />
      </g>
      <path d={LEAF} fill="var(--logo-leaf)" />
      {!small && <path d={VEIN} fill="none" stroke="var(--logo-vein)" strokeWidth={1.8} strokeLinecap="round" />}
    </svg>
  );
}

/** Mark, "Neem" wordmark and the tagline, as in the app's BrandLockup. */
/** The leaf glyph alone: the Neem mark's heart, the Neem Assistant's sign (as in the app). */
export function NeemLeaf({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="30 33 54 54" aria-hidden="true">
      <path d={LEAF} fill="var(--logo-front)" />
      <path d={VEIN} fill="none" stroke="var(--canvas)" strokeWidth={2.6} strokeLinecap="round" />
    </svg>
  );
}

export function BrandLockup({ size = "md", reversed = false }: { size?: "sm" | "md"; reversed?: boolean }) {
  const { t, href } = useLocale();
  const sm = size === "sm";
  return (
    <Link href={href("/")} className="group flex items-center gap-2.5" aria-label={t.brand.home}>
      <span className="transition-transform duration-500 group-hover:-rotate-6">
        <NeemMark size={sm ? 30 : 38} reversed={reversed} />
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={`font-display font-semibold tracking-[-0.01em] ${sm ? "text-[21px]" : "text-[26px]"} ${
            reversed ? "text-[#F5EEDC]" : "text-wordmark"
          }`}>
          Neem
        </span>
        <span
          className={`mt-1 font-sans font-medium uppercase tracking-[0.16em] ${sm ? "text-[7.5px]" : "text-[8.5px]"} ${
            reversed ? "text-[#B9CC9F]" : "text-tagline"
          }`}>
          {t.brand.tagline}
        </span>
      </span>
    </Link>
  );
}
