"use client";

import Link from "next/link";

import { legal, nav } from "@/lib/site";

import { BrandLockup } from "./brand";
import { useLocale } from "./locale";
import { ThemeSwitcher } from "./theme";

/** `width` lines its columns up with the page above. */
export function Footer({ width = "max-w-[1180px]" }: { width?: string }) {
  const { t, href } = useLocale();
  const company = [
    { path: "/about", label: t.footer.about },
    { path: "/blog", label: t.footer.blog },
    { path: "/terms", label: t.footer.terms },
    { path: "/privacy", label: t.footer.privacy },
    { path: "/support", label: t.footer.support },
    { path: "/contact", label: t.footer.contact },
  ];

  return (
    <footer className="relative border-t border-line bg-background/60">
      <div className={`mx-auto grid ${width} gap-10 px-6 py-14 md:grid-cols-[1.3fr_1fr_1fr_1.2fr]`}>
        <div>
          <BrandLockup />
          <p className="mt-5 max-w-xs text-[13.5px] leading-relaxed text-foreground-muted">{t.footer.blurb}</p>
        </div>

        <div>
          <h2 className="text-[11px] font-semibold tracking-[0.14em] text-foreground-subtle uppercase">{t.footer.product}</h2>
          <ul className="mt-4 space-y-2.5">
            {nav
              .filter((item) => item.href.startsWith("/#"))
              .map((item) => (
                <li key={item.id}>
                  <Link href={href(item.href)} className="text-[14px] text-foreground-muted transition-colors hover:text-heading">
                    {t.nav.items[item.id]}
                  </Link>
                </li>
              ))}
          </ul>
        </div>

        <div>
          <h2 className="text-[11px] font-semibold tracking-[0.14em] text-foreground-subtle uppercase">{t.footer.company}</h2>
          <ul className="mt-4 space-y-2.5">
            {company.map((item) => (
              <li key={item.path}>
                <Link href={href(item.path)} className="text-[14px] text-foreground-muted transition-colors hover:text-heading">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-[11px] font-semibold tracking-[0.14em] text-foreground-subtle uppercase">{t.footer.appearance}</h2>
          <div className="mt-4">
            <ThemeSwitcher />
          </div>
        </div>
      </div>
      <div className="border-t border-line">
        <div className={`mx-auto flex ${width} flex-col gap-2 px-6 py-6 text-[12.5px] text-foreground-subtle sm:flex-row sm:items-center sm:justify-between`}>
          <p>
            © 2026 {legal.entityName}. {t.footer.rights}
          </p>
          <p>{t.footer.notMedical}</p>
        </div>
      </div>
    </footer>
  );
}
