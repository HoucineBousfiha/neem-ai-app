"use client";

import { useEffect, useState } from "react";

import { ChevronDownIcon } from "@/components/icons";
import { useLocale } from "@/components/locale";

type Item = { id: string; title: string };

/** Sticky glass contents list (collapsible on phones); the section being read is marked. */
export function TableOfContents({ items }: { items: Item[] }) {
  const { t } = useLocale();
  const [active, setActive] = useState(items[0]?.id);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id);
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    items.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [items]);

  return (
    <>
      <details className="glass group rounded-[24px] lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-[14px] font-medium text-heading [&::-webkit-details-marker]:hidden">
          {t.legal.onThisPage}
          <ChevronDownIcon size={16} className="text-mark transition-transform duration-300 group-open:rotate-180" />
        </summary>
        <div className="px-2 pb-3">
          <Links items={items} active={active} />
        </div>
      </details>

      <nav aria-label={t.legal.onThisPage} className="glass hidden rounded-[24px] p-3 lg:block">
        <p className="px-3 pt-2 pb-2 text-[11px] font-semibold tracking-[0.14em] text-foreground-subtle uppercase">{t.legal.onThisPage}</p>
        <div className="max-h-[calc(100dvh-220px)] overflow-y-auto pe-1">
          <Links items={items} active={active} />
        </div>
      </nav>
    </>
  );
}

function Links({ items, active }: { items: Item[]; active?: string }) {
  return (
    <ol className="space-y-0.5">
      {items.map((item, i) => {
        const current = item.id === active;
        return (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              aria-current={current ? "location" : undefined}
              className={`flex gap-2.5 rounded-xl px-3 py-2 text-[13px] leading-snug transition-colors ${
                current ? "bg-highlight/80 font-medium text-heading" : "text-foreground-muted hover:text-heading"
              }`}>
              <span className={`tabular-nums ${current ? "text-mark" : "text-foreground-subtle"}`}>{String(i + 1).padStart(2, "0")}</span>
              {item.title}
            </a>
          </li>
        );
      })}
    </ol>
  );
}
