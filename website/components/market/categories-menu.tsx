"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { CategoryIcon, ChevronDownIcon, GridIcon } from "@/components/icons";

import { useMarket } from "./context";
import { PANEL, useHoverPanel } from "./hover-panel";

/** Every way in, one step away on every page: the categories, the skin concerns, the deals. */
export function CategoriesMenu() {
  const address = `${usePathname()}?${useSearchParams()}`;
  // Another page: the menu starts closed again.
  return <Menu key={address} />;
}

function Menu() {
  const { t, web, href, categories, concerns } = useMarket();
  const { open, setOpen, area } = useHoverPanel();
  const explore = href("/explore");
  const quiet = "flex min-h-10 items-center rounded-lg px-3 text-[14px] text-foreground hover:bg-surface-muted hover:text-heading";
  return (
    <div {...area} className="hidden shrink-0 lg:block">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`flex h-11 items-center gap-2 rounded-full px-3.5 text-[14.5px] font-semibold text-heading hover:bg-surface-muted ${open ? "bg-surface-muted" : ""}`}>
        <GridIcon size={18} className="text-mark" />
        {web("categories")}
        <ChevronDownIcon size={14} className={open ? "rotate-180" : ""} />
      </button>
      {open && (
        <div className={`${PANEL} inset-x-4 mx-auto grid max-h-[calc(100dvh-90px)] max-w-[1352px] grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-6 overflow-y-auto p-5 sm:inset-x-6`}>
          <nav aria-label={web("categories")}>
            <ul className="grid grid-cols-2 gap-1 lg:grid-cols-3">
              {categories
                .filter((category) => category.parentId === null)
                .map((category) => (
                  <li key={category.id}>
                    <Link href={`${explore}?category=${category.id}`} className="flex min-h-14 items-center gap-3 rounded-xl px-3 text-[14.5px] font-medium text-heading hover:bg-surface-muted">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-highlight text-mark">
                        <CategoryIcon name={category.icon} size={20} />
                      </span>
                      {category.name}
                    </Link>
                  </li>
                ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
              {[
                { to: explore, label: t("explore.allProducts") },
                { to: `${explore}?deal=1`, label: t("explore.deals") },
                { to: `${explore}?sim=1`, label: t("explore.canSimulate") },
              ].map((link) => (
                <Link key={link.to} href={link.to} className={`${quiet} font-semibold text-mark`}>
                  {link.label}
                </Link>
              ))}
            </div>
          </nav>
          <nav aria-label={t("explore.concernTitle")} className="border-s border-line ps-6">
            <h2 className="mb-1.5 px-3 text-[14px] font-semibold text-foreground-muted">{t("explore.concernTitle")}</h2>
            <ul className="grid grid-cols-2 gap-x-1">
              {concerns.map((entry) => (
                <li key={entry.id}>
                  <Link href={`${explore}?concern=${entry.id}`} className={quiet}>
                    {entry.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      )}
    </div>
  );
}
