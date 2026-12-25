"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import type { AdminFound, AdminSearchResponse } from "@/lib/admin-api";

import { useAdminData } from "./data";
import { Icon } from "./icons";
import { statusLabel } from "./labels";

const KINDS: Record<AdminFound["kind"], string> = { order: "Orders", shop: "Shops", product: "Products", user: "Users" };

/** Where a result lives, with its panel open. */
function hrefOf(found: AdminFound) {
  const query = (tab: string) => new URLSearchParams({ tab, q: found.q, id: found.id }).toString();
  if (found.kind === "order") return `/admin/orders?${query("all")}`;
  if (found.kind === "shop") return `/admin/shops?${query("all")}`;
  if (found.kind === "user") return `/admin/users?${query("all")}`;
  if (found.status === "pending_review") return `/admin/products?id=${found.id}`;
  return `/admin/catalog?${query(found.status === "hidden" ? "hidden" : "published")}`;
}

/** One search for the whole marketplace: an order number, a phone, a name, an email. "/" opens it. */
export function GlobalSearch() {
  const router = useRouter();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [asked, setAsked] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setAsked(text.trim());
      setAt(0);
    }, 200);
    return () => clearTimeout(timer);
  }, [text]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = (event.target as HTMLElement).closest("input, textarea, select, [contenteditable]");
      if ((event.key === "/" && !typing) || (event.key === "k" && (event.metaKey || event.ctrlKey))) {
        event.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const { data, error } = useAdminData<AdminSearchResponse>(asked.length >= 2 ? `admin/search?q=${encodeURIComponent(asked)}` : null);
  const results = data?.results ?? [];
  const go = (found: AdminFound) => {
    setOpen(false);
    setText("");
    input.current?.blur();
    router.push(hrefOf(found));
  };

  return (
    <div className="relative w-full max-w-md" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}>
      <Icon name="search" className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-foreground-muted" />
      <input
        ref={input}
        type="search"
        role="combobox"
        aria-expanded={open && asked.length >= 2}
        aria-controls={listId}
        aria-activedescendant={open && results[at] ? `${listId}-${at}` : undefined}
        aria-label="Search orders, shops, products and users"
        placeholder="Order, phone, shop, product, user"
        value={text}
        maxLength={80}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            input.current?.blur();
          } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setAt((now) => Math.max(0, Math.min(results.length - 1, now + (event.key === "ArrowDown" ? 1 : -1))));
          } else if (event.key === "Enter" && results[at] && text.trim() === asked) go(results[at]);
        }}
        className="w-full rounded-lg border border-line bg-background py-2 pe-3 ps-9 text-[13.5px] text-foreground outline-none placeholder:text-foreground-muted focus:border-mark"
      />
      {open && asked.length >= 2 && (
        <div id={listId} role="listbox" aria-label="Results" className="absolute inset-x-0 top-full z-50 mt-1.5 max-h-[70dvh] overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-2xl">
          {results.length === 0 ? (
            <p className="px-3 py-4 text-[13.5px] text-foreground-muted">{error ? "The search didn't load. Try again." : data ? `Nothing matches "${asked}".` : "Searching…"}</p>
          ) : (
            results.map((found, index) => (
              <div key={`${found.kind}-${found.id}`}>
                {found.kind !== results[index - 1]?.kind && <div className="px-3 pb-1 pt-2 text-[12px] font-medium text-foreground-muted">{KINDS[found.kind]}</div>}
                <button
                  type="button"
                  role="option"
                  id={`${listId}-${index}`}
                  aria-selected={index === at}
                  tabIndex={-1}
                  onMouseEnter={() => setAt(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => go(found)}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-start ${index === at ? "bg-surface-muted" : ""}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium text-heading">{found.title}</span>
                    <span className="block truncate text-[12.5px] text-foreground-muted">{found.detail}</span>
                  </span>
                  <span className="shrink-0 text-[12px] text-foreground-muted">{statusLabel(found.status)}</span>
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
