"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ThemeSwitcher } from "@/components/theme";
import { useLocale } from "@/components/locale";
import { stripLocale } from "@/lib/i18n";
import { legal } from "@/lib/site";

import { LanguageLinks } from "./header";
import { PAGE } from "./parts";

/** The shop's footer: a few lines, so a page ends soon after its content. Only what helps an order while ordering. */
export function MarketFooter() {
  const { t, href } = useLocale();
  const ordering = stripLocale(usePathname()).startsWith("/checkout");
  const links = [
    { path: "/support", label: t.footer.support },
    { path: "/contact", label: t.footer.contact },
    ...(ordering ? [] : [{ path: "/about", label: t.footer.about }, { path: "/blog", label: t.footer.blog }]),
    { path: "/terms", label: t.footer.terms },
    { path: "/privacy", label: t.footer.privacy },
  ];
  return (
    <footer className="border-t border-line">
      <div className={`${PAGE} py-5`}>
        <div className="flex flex-col gap-x-8 gap-y-3 lg:flex-row lg:items-center lg:justify-between">
          <ul className="grid grid-cols-2 gap-x-6 sm:flex sm:flex-wrap">
            {links.map((link) => (
              <li key={link.path}>
                <Link href={href(link.path)} className="flex min-h-10 items-center text-[14px] text-foreground-muted hover:text-heading">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <LanguageLinks />
            <ThemeSwitcher />
          </div>
        </div>
        <p className="mt-4 text-[12.5px] leading-relaxed text-foreground-muted">
          © 2026 {legal.entityName}. {t.footer.rights} {t.footer.notMedical}
        </p>
      </div>
    </footer>
  );
}
