"use client";

import { motion, useScroll, useSpring } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { LANGUAGE_NAMES, LOCALES, localeHref, stripLocale } from "@/lib/i18n";
import { nav } from "@/lib/site";

import { BrandLockup } from "./brand";
import { ArrowRightIcon, CheckIcon, ChevronDownIcon, CloseIcon, GlobeIcon, MenuIcon } from "./icons";
import { useLocale } from "./locale";
import { SPRING, useIntroDone } from "./motion";
import { ThemeSwitcher } from "./theme";

/**
 * Floating liquid-glass navbar: a capsule of frosted glass with a specular rim, a caustic light
 * that follows the pointer, and a glass droplet that slides to the hovered or current section.
 * It tightens and frosts a little more once the page scrolls.
 */
export function Navbar() {
  const { t, href } = useLocale();
  // The language-free path: "/fr/blog" is the blog, "/ar" the home page.
  const pathname = stripLocale(usePathname());
  const isHome = pathname === "/";
  const barRef = useRef<HTMLDivElement>(null);
  const linksRef = useRef<HTMLDivElement>(null);
  const linkRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [droplet, setDroplet] = useState<{ left: number; width: number } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const introDone = useIntroDone();
  // Reading progress: a hairline of light along the bottom of the glass, growing out from the middle.
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 26 });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // The section in view is the current link (home page only).
  useEffect(() => {
    if (!isHome) return;
    const sections = nav.map((item) => document.getElementById(item.id)).filter((el): el is HTMLElement => !!el);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
        }
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    sections.forEach((s) => observer.observe(s));
    const onTop = () => window.scrollY < 200 && setActive(null);
    window.addEventListener("scroll", onTop, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onTop);
    };
  }, [isHome]);

  // Home: the section in view. Elsewhere: the page the link leads to (e.g. any /blog page).
  const activeIndex = isHome
    ? nav.findIndex((item) => item.id === active)
    : nav.findIndex((item) => !item.href.includes("#") && pathname.startsWith(item.href));
  const target = hovered ?? (activeIndex >= 0 ? activeIndex : null);

  useLayoutEffect(() => {
    const measure = () => {
      const link = target == null ? null : linkRefs.current[target];
      if (!link) return setDroplet((d) => (d ? { ...d, width: 0 } : null));
      setDroplet({ left: link.offsetLeft, width: link.offsetWidth });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [target]);

  // The caustic highlight follows the pointer without re-rendering.
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const bar = barRef.current;
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    bar.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    bar.style.setProperty("--my", `${e.clientY - rect.top}px`);
  };

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <motion.header
      initial={{ y: -90, opacity: 0 }}
      animate={introDone ? { y: 0, opacity: 1 } : undefined}
      transition={{ ...SPRING, delay: 0.2 }}
      className={`reveal fixed inset-x-0 z-50 px-4 transition-[top] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-6 ${
        scrolled ? "top-2.5" : "top-4"
      }`}>
      <div className="mx-auto max-w-[1180px]">
        <div
          ref={barRef}
          onPointerMove={onPointerMove}
          className={`liquid-glass flex items-center justify-between rounded-full pe-2.5 ps-5 sm:ps-6 ${
            scrolled ? "py-2" : "py-2.5 sm:py-3"
          }`}>
          <BrandLockup size="sm" />
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-8 bottom-0 h-px overflow-hidden rounded-full">
            <motion.span
              className="block h-full origin-center bg-gradient-to-r from-transparent via-mark to-transparent"
              style={{ scaleX: progress, opacity: scrolled ? 1 : 0 }}
            />
          </span>

          <nav aria-label={t.nav.main} className="hidden lg:block">
            <div ref={linksRef} className="relative flex items-center gap-1" onMouseLeave={() => setHovered(null)}>
              {droplet && (
                <span
                  aria-hidden="true"
                  className="nav-droplet"
                  style={{ left: droplet.left, width: droplet.width, opacity: target == null ? 0 : 1 }}
                />
              )}
              {nav.map((item, i) => {
                const current = i === activeIndex;
                return (
                  <Link
                    key={item.id}
                    href={href(item.href)}
                    ref={(el) => {
                      linkRefs.current[i] = el;
                    }}
                    onMouseEnter={() => setHovered(i)}
                    onFocus={() => setHovered(i)}
                    onBlur={() => setHovered(null)}
                    aria-current={current ? "location" : undefined}
                    className={`relative z-10 rounded-full px-4 py-2 text-[13.5px] font-medium transition-colors duration-300 ${
                      current || hovered === i ? "text-heading" : "text-foreground-muted"
                    }`}>
                    {t.nav.items[item.id]}
                  </Link>
                );
              })}
            </div>
          </nav>

          <div className="flex items-center gap-2">
            <LanguagePill />
            <Link
              href={href("/#download")}
              className="btn-primary hidden items-center gap-2 rounded-full px-5 py-2.5 text-[13.5px] font-semibold transition-[filter,transform] duration-300 hover:brightness-110 active:scale-[0.98] sm:flex">
              {t.nav.download}
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              aria-label={menuOpen ? t.nav.closeMenu : t.nav.openMenu}
              className="glass-lite flex size-10 items-center justify-center rounded-full text-heading transition-transform active:scale-95 lg:hidden">
              {menuOpen ? <CloseIcon size={19} /> : <MenuIcon size={19} />}
            </button>
          </div>
        </div>

        {/* Mobile sheet: a glass panel that drops from the bar. */}
        <div
          id="mobile-menu"
          className={`duration-400 origin-top transition-[opacity,transform] ease-[cubic-bezier(0.22,1,0.36,1)] lg:hidden ${
            menuOpen
              ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
              : "pointer-events-none -translate-y-2 scale-[0.98] opacity-0"
          }`}
          inert={!menuOpen}>
          <div className="liquid-glass mt-2 rounded-[28px] p-3">
            <nav aria-label={t.nav.mobile} className="flex flex-col">
              {nav.map((item, i) => (
                <Link
                  key={item.id}
                  href={href(item.href)}
                  onClick={() => setMenuOpen(false)}
                  className={`flex items-center justify-between rounded-2xl px-4 py-3.5 text-[15px] font-medium transition-colors hover:bg-white/30 dark:hover:bg-white/5 ${
                    i === activeIndex ? "text-heading" : "text-foreground"
                  }`}>
                  {t.nav.items[item.id]}
                  <ArrowRightIcon size={16} className="text-mark rtl:-scale-x-100" />
                </Link>
              ))}
            </nav>
            <div className="border-line mt-2 flex flex-wrap items-center justify-between gap-3 border-t px-2 pb-1 pt-4">
              <ThemeSwitcher />
              <Link
                href={href("/#download")}
                onClick={() => setMenuOpen(false)}
                className="btn-primary flex items-center gap-2 rounded-full px-5 py-2.5 text-[14px] font-semibold">
                {t.nav.download} <ArrowRightIcon size={15} className="rtl:-scale-x-100" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </motion.header>
  );
}

/**
 * The language pill: EN / FR / AR. Picking a language opens the same page in it (the article, the
 * section), and the choice is a plain link, so it works without JavaScript too.
 */
function LanguagePill() {
  const { locale, t } = useLocale();
  const pathname = stripLocale(usePathname());
  const [open, setOpen] = useState(false);
  const [hash, setHash] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => {
          // Keep the section being read (e.g. #faq) when switching.
          setHash(window.location.hash);
          setOpen((o) => !o);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t.nav.languageCurrent}
        className="glass-lite flex h-10 items-center gap-1.5 rounded-full pe-3 ps-3.5 text-[13px] font-semibold text-heading transition-transform active:scale-95">
        {locale.toUpperCase()}
        <ChevronDownIcon size={15} className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
      </button>
      <div
        role="menu"
        aria-label={t.nav.language}
        className={`liquid-glass absolute end-0 top-[calc(100%+10px)] w-52 origin-top-right rounded-3xl p-1.5 transition-[opacity,transform] duration-300 rtl:origin-top-left ${
          open ? "scale-100 opacity-100" : "pointer-events-none scale-95 opacity-0"
        }`}
        inert={!open}>
        <p className="flex items-center gap-2 px-3 pb-1.5 pt-2 text-[11px] font-medium uppercase tracking-[0.12em] text-foreground-subtle">
          <GlobeIcon size={13} /> {t.nav.language}
        </p>
        {LOCALES.map((code) => (
          <a
            key={code}
            role="menuitemradio"
            aria-checked={code === locale}
            href={`${localeHref(code, pathname)}${hash}`}
            hrefLang={code}
            lang={code}
            className={`flex items-center justify-between rounded-2xl px-3 py-2.5 text-[14px] transition-colors hover:bg-white/30 dark:hover:bg-white/5 ${
              code === locale ? "font-semibold text-heading" : "text-foreground"
            }`}>
            <span>{LANGUAGE_NAMES[code]}</span>
            {code === locale && <CheckIcon size={16} className="text-mark" />}
          </a>
        ))}
      </div>
    </div>
  );
}
