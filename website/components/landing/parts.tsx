"use client";

import Image from "next/image";
import Link from "next/link";

import { AppleLogo, ArrowRightIcon, GooglePlayLogo } from "@/components/icons";
import { useLocale } from "@/components/locale";
import { Reveal, WordReveal } from "@/components/motion";
import { site } from "@/lib/site";

const inStore = (url: string) => url.startsWith("http");

/**
 * App Store and Google Play badges, drawn in the store style (black capsule, white type). Until the
 * app is in a store, its badge leads to the landing page's download section; with `soon` (pages
 * without that section) it is no link and a line says the app is coming.
 */
export function StoreBadges({ className = "", onDark = false, soon = false }: { className?: string; onDark?: boolean; soon?: boolean }) {
  const { t } = useLocale();
  const badge = `group flex h-[52px] items-center gap-2.5 rounded-[14px] ps-3.5 pe-5`;
  const lift = "transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 active:scale-[0.98]";
  const to = (url: string) => (soon && !inStore(url) ? undefined : url);
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`}>
      <a
        href={to(site.appStoreUrl)}
        className={`${badge} ${to(site.appStoreUrl) ? lift : ""} bg-[#0B1A12] text-white shadow-[0_12px_28px_-14px_rgba(11,58,36,0.8)] ring-1 ring-white/10 dark:bg-white dark:text-[#0B1A12]`}>
        <AppleLogo size={26} />
        <span className="flex flex-col leading-none">
          <span className="text-[9.5px] font-medium opacity-80">{t.stores.appStoreTop}</span>
          <span className="mt-0.5 text-[17px] font-semibold tracking-[-0.01em]">{t.stores.appStore}</span>
        </span>
      </a>
      <a
        href={to(site.playStoreUrl)}
        className={`${badge} ${to(site.playStoreUrl) ? lift : ""} ${
          onDark
            ? "border border-white/30 bg-white/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] backdrop-blur-xl"
            : "glass text-heading"
        }`}>
        <GooglePlayLogo size={24} />
        <span className="flex flex-col leading-none">
          <span className="text-[9.5px] font-medium tracking-[0.06em] uppercase opacity-75">{t.stores.playTop}</span>
          <span className="mt-0.5 text-[17px] font-semibold tracking-[-0.01em]">{t.stores.play}</span>
        </span>
      </a>
      {soon && !inStore(site.appStoreUrl) && !inStore(site.playStoreUrl) && <p className={`w-full text-[13px] ${onDark ? "text-on-brand/80" : "text-foreground-muted"}`}>{t.download.soon}</p>}
    </div>
  );
}

/**
 * A full-bleed photo backdrop from ImageKit. Bright cream photos fade back in dark mode (only a
 * hint of the leaves stays over the dark canvas), so text keeps its contrast.
 */
export function Backdrop({
  src,
  className = "",
  imageClassName = "object-cover",
  dim = true,
  preload = false,
}: {
  src: string;
  className?: string;
  imageClassName?: string;
  /** Fade back in dark mode (for bright photos). */
  dim?: boolean;
  preload?: boolean;
}) {
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      <Image
        src={src}
        alt=""
        fill
        sizes="100vw"
        preload={preload}
        className={`${imageClassName} ${dim ? "dark:opacity-[0.16] dark:saturate-[0.85]" : ""}`}
      />
    </div>
  );
}

export function SectionHeading({ title, subtitle, className = "" }: { title: string; subtitle?: string; className?: string }) {
  return (
    <div className={`mx-auto max-w-2xl text-center ${className}`}>
      <h2 className="font-display text-[34px] leading-[1.1] font-semibold tracking-[-0.015em] text-heading sm:text-[44px]">
        <WordReveal text={title} />
      </h2>
      {subtitle && (
        <Reveal delay={0.3} y={16}>
          <p className="mt-3 text-[15px] leading-relaxed text-foreground-muted sm:text-[16px]">{subtitle}</p>
        </Reveal>
      )}
    </div>
  );
}

/** Secondary action: a glass capsule (the primary one stays the solid forest gradient). `href` is a site path, in the page's language. */
export function GlassLink({ href, children, onPhoto = false }: { href: string; children: React.ReactNode; onPhoto?: boolean }) {
  const { href: localize } = useLocale();
  return (
    <Link
      href={localize(href)}
      className={`group inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[14px] font-semibold transition-transform duration-300 active:scale-[0.98] ${
        onPhoto
          ? "border border-white/35 bg-white/12 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] backdrop-blur-xl hover:bg-white/20"
          : "glass text-heading"
      }`}>
      {children}
      <ArrowRightIcon size={16} className="transition-transform duration-300 group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />
    </Link>
  );
}

export function PrimaryLink({ href, children }: { href: string; children: React.ReactNode }) {
  const { href: localize } = useLocale();
  return (
    <Link
      href={localize(href)}
      className="btn-primary group inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[14px] font-semibold transition-[filter,transform] duration-300 hover:brightness-110 active:scale-[0.98]">
      {children}
      <ArrowRightIcon size={16} className="transition-transform duration-300 group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />
    </Link>
  );
}
