"use client";

import { useEffect, useState } from "react";

import { useMarket } from "./context";

/** The product page's blocks as tabs that stay under the header and follow the scroll, as in the app. */
export function SectionTabs({ sections }: { sections: { id: string; label: string }[] }) {
  const { t } = useMarket();
  const [on, setOn] = useState(sections[0]!.id);
  const ids = sections.map((section) => section.id).join(",");

  useEffect(() => {
    const blocks = ids.split(",").map((id) => document.getElementById(id));
    const look = () => {
      // The block under the tabs: the last one whose top passed a third of the page.
      const line = window.innerHeight * 0.35;
      const passed = blocks.filter((block) => block && block.getBoundingClientRect().top <= line);
      const last = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4 ? blocks.at(-1) : passed.at(-1);
      setOn((last ?? blocks[0])?.id ?? "");
    };
    look();
    window.addEventListener("scroll", look, { passive: true });
    return () => window.removeEventListener("scroll", look);
  }, [ids]);

  return (
    <nav aria-label={t("product.sections")} className="sticky top-[var(--bar)] z-20 -mx-4 border-b border-line bg-canvas px-4 sm:-mx-6 sm:px-6 md:mx-0 md:px-0">
      <ul className="no-scrollbar flex gap-1 overflow-x-auto">
        {sections.map((section) => (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              aria-current={on === section.id ? "true" : undefined}
              className={`flex h-12 items-center border-b-[3px] px-3 text-[14.5px] whitespace-nowrap ${on === section.id ? "border-mark font-semibold text-heading" : "border-transparent font-medium text-foreground-muted hover:text-heading"}`}>
              {section.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
