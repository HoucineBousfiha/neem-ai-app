"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useLocale } from "@/components/locale";
import { stripLocale } from "@/lib/i18n";
import { legal } from "@/lib/site";

import { useMarket } from "./context";
import { PAGE } from "./parts";

/** The shop's footer: a few lines, so a page ends soon after its content. Only what helps an order while ordering. Language and appearance are in the bar above the header. */
export function MarketFooter() {
  const { t, href } = useLocale();
  const { t: shop, report } = useMarket();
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
        <ul className="grid grid-cols-2 gap-x-6 sm:flex sm:flex-wrap">
          {links.map((link) => (
            <li key={link.path}>
              <Link href={href(link.path)} className="flex min-h-10 items-center text-[14px] text-foreground-muted hover:text-heading">
                {link.label}
              </Link>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => report({ kind: "general", subject: null })} className="flex min-h-10 items-center text-start text-[14px] text-foreground-muted hover:text-heading">
              {shop("report.title")}
            </button>
          </li>
        </ul>
        <p className="mt-4 text-[12.5px] leading-relaxed text-foreground-muted">
          © 2026 {legal.entityName}. {t.footer.rights} {t.footer.notMedical}
        </p>
      </div>
    </footer>
  );
}
