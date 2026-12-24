"use client";

import { useAuth } from "@clerk/nextjs";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useState } from "react";

import { AdminApiError, type AdminCatalogProduct, type AdminCatalogResponse, type AdminCatalogTab, type AdminIngredientSource, adminFetch, adminPost } from "@/lib/admin-api";
import { parseInci } from "@/neem/shared/marketplace/listing";

import { CorrectionsAdmin } from "./corrections";
import { Button, Card, Empty, type Flash, FlashBanner, failureText, ListSkeleton, LoadFailed, PageHeader, Pill, ReasonForm, Tabs } from "./ui";

type Tab = AdminCatalogTab | "corrections";
const TABS: { id: Tab; label: string }[] = [
  { id: "published", label: "Published" },
  { id: "hidden", label: "Hidden" },
  { id: "corrections", label: "Suggestions from shops" },
];
const isTab = (value: string | null): value is Tab => TABS.some((tab) => tab.id === value);

const SOURCES: { id: AdminIngredientSource; label: string }[] = [
  { id: "label", label: "Read from the label" },
  { id: "brand", label: "From the brand" },
  { id: "seller", label: "Typed by a shop" },
  { id: "admin", label: "Set by Neem" },
];

type Category = { id: string; name: string };
type Load = { status: "loading" } | { status: "ready"; items: AdminCatalogProduct[]; categories: Category[] } | { status: "error" };

/** The edit as the server reads it (shared/marketplace/catalog-edit.ts). */
type EditBody = {
  name: string;
  categoryId: string;
  description: { en: string; fr: string; ar: string };
  ingredients: string;
  ingredientSource: AdminIngredientSource;
  simulation: "eligible" | "ineligible";
};

/**
 * Catalog (PLAN.md 7.2): find a published or hidden product, edit its shared data, hide it from
 * buyers or show it again, and merge a duplicate into the product that stays. The tab and the search
 * are kept in the address.
 */
export function CatalogAdmin() {
  const { getToken } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tabParam = params.get("tab");
  const tab: Tab = isTab(tabParam) ? tabParam : "published";
  const q = params.get("q") ?? "";
  const [draft, setDraft] = useState(q);
  const [catalog, setCatalog] = useState<Load>({ status: "loading" });
  const [flash, setFlash] = useState<Flash>(null);
  // A new id each time, so the same message twice still shows again.
  const say = (tone: "good" | "bad", text: string) => setFlash((current) => ({ tone, text, id: (current?.id ?? 0) + 1 }));

  const fetchCatalog = useCallback(() => {
    // Suggestions load in their own list.
    if (tab === "corrections") return;
    adminFetch<AdminCatalogResponse>(`admin/catalog?${new URLSearchParams({ tab, ...(q ? { q } : {}) })}`, getToken)
      .then((data) => setCatalog({ status: "ready", items: data.products, categories: data.categories }))
      .catch(() => setCatalog({ status: "error" }));
  }, [tab, q, getToken]);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  const go = (nextTab: Tab, nextQ: string) => {
    if (nextTab === tab && nextQ === q) return;
    setFlash(null);
    setCatalog({ status: "loading" });
    const search = new URLSearchParams();
    if (nextTab !== "published") search.set("tab", nextTab);
    if (nextQ) search.set("q", nextQ);
    router.replace(search.size ? `${pathname}?${search}` : pathname, { scroll: false });
  };

  const reload = () => {
    setCatalog({ status: "loading" });
    fetchCatalog();
  };

  const swap = (id: string, next: AdminCatalogProduct | null) =>
    setCatalog((current) =>
      current.status === "ready" ? { ...current, items: next ? current.items.map((item) => (item.id === id ? next : item)) : current.items.filter((item) => item.id !== id) } : current,
    );
  const putBack = (product: AdminCatalogProduct) =>
    setCatalog((current) => (current.status === "ready" ? { ...current, items: current.items.some((item) => item.id === product.id) ? current.items.map((item) => (item.id === product.id ? product : item)) : [product, ...current.items] } : current));

  /** Shows the edit at once and puts the product back as it was if the save fails. */
  const save = (product: AdminCatalogProduct, body: EditBody, categories: Category[]) => {
    const inci = parseInci(body.ingredients);
    const description = Object.fromEntries(Object.entries(body.description).filter(([, text]) => text.trim()).map(([locale, text]) => [locale, text.trim()]));
    swap(product.id, {
      ...product,
      name: body.name.trim().replace(/\s+/g, " "),
      categoryId: body.categoryId,
      category: categories.find((category) => category.id === body.categoryId)?.name ?? body.categoryId,
      description,
      ingredients: inci.length > 0 ? { inci, source: body.ingredientSource } : null,
      simulation: body.simulation,
    });
    say("good", `${body.name.trim()} is saved.`);
    adminPost(`admin/catalog/${product.id}/edit`, getToken, body).catch((err: unknown) => {
      putBack(product);
      const code = err instanceof AdminApiError ? err.code : null;
      if (code === "name_taken") say("bad", `${product.brand} already has a product named "${body.name.trim()}". If it's the same product, merge them instead.`);
      else if (code?.startsWith("invalid_")) say("bad", `${product.name} didn't save: check the ${code.slice("invalid_".length)}.`);
      else say("bad", failureText(err, product.name));
    });
  };

  const setVisibility = (product: AdminCatalogProduct, action: "hide" | "show", reason: string) => {
    swap(product.id, null);
    say("good", action === "hide" ? `${product.name} is hidden from buyers, with its offers.` : `${product.name} is back in the catalog.`);
    adminPost(`admin/catalog/${product.id}/action`, getToken, { action, reason }).catch((err: unknown) => {
      putBack(product);
      say("bad", failureText(err, product.name));
    });
  };

  // The duplicate leaves at once; the banner then says what moved, or a refusal names the shops to ask.
  const merge = (product: AdminCatalogProduct, into: AdminCatalogProduct) => {
    swap(product.id, null);
    say("good", `${product.name} is merged into ${into.brand} ${into.name}.`);
    adminPost<{ ok: true; offersMoved: number; variantsMoved: number }>(`admin/catalog/${product.id}/merge`, getToken, { into: into.id })
      .then((result) => {
        const moved = [result.offersMoved === 1 ? "1 offer" : `${result.offersMoved} offers`, result.variantsMoved === 1 ? "1 size" : `${result.variantsMoved} sizes`].join(" and ");
        say("good", `${product.name} is merged into ${into.brand} ${into.name}: ${moved} moved. The duplicate is hidden.`);
        swap(into.id, { ...into, liveOffers: into.liveOffers + result.offersMoved });
      })
      .catch((err: unknown) => {
        putBack(product);
        const shops = err instanceof AdminApiError && err.code === "conflict" && Array.isArray(err.body?.shops) ? (err.body.shops as string[]) : null;
        if (shops) say("bad", `Not merged: ${shops.join(", ")} ${shops.length === 1 ? "sells" : "sell"} both products. Ask them to remove one offer, then merge.`);
        else say("bad", failureText(err, `Merging ${product.name}`));
      });
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Catalog" intro="The products buyers see. Fix shared data, hide a product, or merge a duplicate into the one that stays." />
      <div className="flex flex-wrap items-center gap-3">
        <Tabs tabs={TABS} current={tab} onChange={(next) => go(next, next === "corrections" ? "" : q)} />
        {tab !== "corrections" && (
        <form
          role="search"
          className="flex min-w-[260px] flex-1 gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            go(tab, draft.trim());
          }}>
          <input
            type="search"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Product, brand, ingredient or slug"
            aria-label="Search the catalog"
            maxLength={80}
            className="min-w-0 flex-1 rounded-full border border-line bg-surface px-4 py-2 text-[14px] text-foreground outline-none placeholder:text-foreground-subtle focus:border-mark"
          />
          <Button type="submit">Search</Button>
        </form>
        )}
      </div>
      <FlashBanner key={flash?.id} flash={flash} onDone={() => setFlash(null)} />
      {tab === "corrections" ? (
        <CorrectionsAdmin say={say} />
      ) : catalog.status === "loading" ? (
        <ListSkeleton />
      ) : catalog.status === "error" ? (
        <LoadFailed what="The catalog" onRetry={reload} />
      ) : catalog.items.length === 0 ? (
        <Empty text={q ? `No ${tab} products match "${q}".` : tab === "hidden" ? "No hidden products." : "No published products yet."} />
      ) : (
        <div className="flex flex-col gap-4">
          {catalog.items.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              categories={catalog.categories}
              onSave={(body) => save(product, body, catalog.categories)}
              onVisibility={(action, reason) => setVisibility(product, action, reason)}
              onMerge={(into) => merge(product, into)}
            />
          ))}
          {catalog.items.length >= 60 && <p className="text-center text-[13px] text-foreground-muted">Showing the 60 most recently changed. Search to find others.</p>}
        </div>
      )}
    </div>
  );
}

const SIMULATION: Record<AdminCatalogProduct["simulation"], { label: string; tone: "neutral" | "good" | "bad" }> = {
  eligible: { label: "Simulate: yes", tone: "good" },
  ineligible: { label: "Simulate: no", tone: "neutral" },
  proposed_yes: { label: "Simulate: AI says yes, not confirmed", tone: "neutral" },
  proposed_no: { label: "Simulate: AI says no, not confirmed", tone: "neutral" },
};

type Mode = "view" | "edit" | "hide" | "show" | "merge";

function ProductCard({
  product,
  categories,
  onSave,
  onVisibility,
  onMerge,
}: {
  product: AdminCatalogProduct;
  categories: Category[];
  onSave: (body: EditBody) => void;
  onVisibility: (action: "hide" | "show", reason: string) => void;
  onMerge: (into: AdminCatalogProduct) => void;
}) {
  const [mode, setMode] = useState<Mode>("view");
  const description = product.description.fr ?? product.description.en ?? product.description.ar;
  const simulation = SIMULATION[product.simulation];
  return (
    <Card>
      <div className="flex gap-4">
        <div className="size-20 shrink-0 overflow-hidden rounded-[14px] border border-line bg-surface-muted">
          {/* ImageKit already sizes it: opened as it is, not through the site's image loader. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {product.image && <img src={product.image} alt="" className="size-full object-contain" />}
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <h2 className="text-[16.5px] font-semibold text-heading">
            <span className="text-foreground-muted">{product.brand}</span> {product.name}
          </h2>
          <p className="text-[13px] text-foreground-muted">
            {product.category} · {product.variants.join(", ") || "no sizes"} · {product.liveOffers === 1 ? "1 live offer" : `${product.liveOffers} live offers`} · {product.orders === 1 ? "1 order" : `${product.orders} orders`}
          </p>
          <div className="flex flex-wrap gap-1.5">
            <Pill tone={simulation.tone}>{simulation.label}</Pill>
            {!product.ingredients && <Pill tone="bad">No ingredient list</Pill>}
            {product.reviewNote?.startsWith("Merged into ") && <Pill>{product.reviewNote}</Pill>}
          </div>
        </div>
      </div>
      {description && mode === "view" && <p className="line-clamp-3 max-w-[80ch] text-[14px] leading-relaxed text-foreground">{description}</p>}

      {mode === "edit" ? (
        <EditForm product={product} categories={categories} onSave={(body) => {
            onSave(body);
            setMode("view");
          }} onCancel={() => setMode("view")} />
      ) : mode === "hide" ? (
        <ReasonForm
          label="Why hide it? Buyers stop seeing it and its offers; shops keep their offers."
          placeholder="e.g. Discontinued by the brand"
          confirm="Hide product"
          danger
          onConfirm={(reason) => onVisibility("hide", reason)}
          onCancel={() => setMode("view")}
        />
      ) : mode === "show" ? (
        <ReasonForm label="Why show it again?" placeholder="e.g. Back on sale in Morocco" confirm="Show product" onConfirm={(reason) => onVisibility("show", reason)} onCancel={() => setMode("view")} />
      ) : mode === "merge" ? (
        <MergePicker product={product} onMerge={onMerge} onCancel={() => setMode("view")} />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setMode("edit")}>Edit</Button>
          {!product.reviewNote?.startsWith("Merged into ") && <Button onClick={() => setMode("merge")}>Merge into…</Button>}
          {product.status === "published" ? (
            <Button kind="danger" onClick={() => setMode("hide")}>
              Hide
            </Button>
          ) : (
            <Button onClick={() => setMode("show")}>Show again</Button>
          )}
        </div>
      )}
    </Card>
  );
}

const field = "rounded-[14px] border border-line bg-surface px-3.5 py-2.5 text-[14px] text-foreground outline-none placeholder:text-foreground-subtle focus:border-mark";
const labelClass = "text-[12px] font-semibold uppercase tracking-[1px] text-foreground-subtle";

function EditForm({ product, categories, onSave, onCancel }: { product: AdminCatalogProduct; categories: Category[]; onSave: (body: EditBody) => void; onCancel: () => void }) {
  const id = useId();
  const [body, setBody] = useState<EditBody>({
    name: product.name,
    categoryId: product.categoryId,
    description: { en: product.description.en ?? "", fr: product.description.fr ?? "", ar: product.description.ar ?? "" },
    ingredients: product.ingredients?.inci.join(", ") ?? "",
    ingredientSource: product.ingredients?.source ?? "label",
    simulation: product.simulation === "eligible" || product.simulation === "proposed_yes" ? "eligible" : "ineligible",
  });
  const set = <K extends keyof EditBody>(key: K, value: EditBody[K]) => setBody((current) => ({ ...current, [key]: value }));
  const count = parseInci(body.ingredients).length;
  const ready = body.name.trim().length >= 2;
  return (
    <form
      className="flex flex-col gap-4 rounded-[18px] bg-surface-muted p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onSave(body);
      }}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className={labelClass}>Name (without the brand)</span>
          <input value={body.name} maxLength={120} onChange={(event) => set("name", event.target.value)} className={field} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={labelClass}>Category</span>
          <select value={body.categoryId} onChange={(event) => set("categoryId", event.target.value)} className={field}>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {(["fr", "en", "ar"] as const).map((locale) => (
        <label key={locale} className="flex flex-col gap-1.5">
          <span className={labelClass}>Description · {{ fr: "French", en: "English", ar: "Arabic" }[locale]}</span>
          <textarea
            dir={locale === "ar" ? "rtl" : "ltr"}
            value={body.description[locale]}
            maxLength={1500}
            rows={3}
            onChange={(event) => set("description", { ...body.description, [locale]: event.target.value })}
            className={`${field} resize-y`}
          />
        </label>
      ))}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-inci`} className={labelClass}>
          Ingredients (INCI, as on the label) · {count}
        </label>
        <textarea id={`${id}-inci`} value={body.ingredients} maxLength={4000} rows={3} onChange={(event) => set("ingredients", event.target.value)} placeholder="Aqua, Glycerin, Niacinamide…" className={`${field} resize-y`} />
        {count > 0 && (
          <select aria-label="Where the ingredients come from" value={body.ingredientSource} onChange={(event) => set("ingredientSource", event.target.value as AdminIngredientSource)} className={`${field} w-fit`}>
            {SOURCES.map((source) => (
              <option key={source.id} value={source.id}>
                {source.label}
              </option>
            ))}
          </select>
        )}
      </div>
      <fieldset className="flex flex-wrap items-center gap-3">
        <legend className="sr-only">Can buyers simulate it?</legend>
        <span className="text-[13.5px] font-semibold text-heading">Can buyers simulate it on their face?</span>
        <div role="radiogroup" className="flex w-fit gap-1 rounded-full border border-line bg-surface p-1">
          {(["eligible", "ineligible"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={body.simulation === value}
              onClick={() => set("simulation", value)}
              className={`rounded-full px-4 py-1.5 text-[13.5px] font-medium transition-colors ${body.simulation === value ? "bg-surface-muted text-heading shadow-sm" : "text-foreground-muted hover:text-heading"}`}>
              {value === "eligible" ? "Yes" : "No"}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" kind="primary" disabled={!ready}>
          Save
        </Button>
        <Button onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

/** Finds the product that stays (published, not this one), then asks once before merging. */
function MergePicker({ product, onMerge, onCancel }: { product: AdminCatalogProduct; onMerge: (into: AdminCatalogProduct) => void; onCancel: () => void }) {
  const { getToken } = useAuth();
  // The duplicate's full name rarely matches the original word for word: start from the brand and the first word.
  const [query, setQuery] = useState(`${product.brand} ${product.name.split(" ")[0] ?? ""}`.trim());
  const [results, setResults] = useState<{ status: "idle" | "loading" | "error" } | { status: "ready"; items: AdminCatalogProduct[] }>({ status: "idle" });
  const [chosen, setChosen] = useState<AdminCatalogProduct | null>(null);

  const search = (text: string) => {
    setResults({ status: "loading" });
    setChosen(null);
    adminFetch<AdminCatalogResponse>(`admin/catalog?${new URLSearchParams({ tab: "published", q: text })}`, getToken)
      .then((data) => setResults({ status: "ready", items: data.products.filter((item) => item.id !== product.id) }))
      .catch(() => setResults({ status: "error" }));
  };

  return (
    <div className="flex flex-col gap-3 rounded-[18px] bg-surface-muted p-4">
      <p className="text-[13.5px] font-medium text-heading">Which product stays? Offers, sizes, orders, reviews and favorites move to it, and this one is hidden.</p>
      <form
        role="search"
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (query.trim()) search(query.trim());
        }}>
        <input type="search" autoFocus value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Find the product that stays" maxLength={80} className={`${field} min-w-0 flex-1`} />
        <Button type="submit">Find</Button>
      </form>
      {results.status === "loading" && <div aria-busy="true" aria-label="Loading" className="h-16 animate-pulse rounded-[14px] bg-surface" />}
      {results.status === "error" && <p className="text-[13.5px] text-danger">The search didn&apos;t load. Try again.</p>}
      {results.status === "ready" &&
        (results.items.length === 0 ? (
          <p className="text-[13.5px] text-foreground-muted">No other published product matches.</p>
        ) : (
          <ul role="radiogroup" aria-label="Product that stays" className="flex flex-col gap-1.5">
            {results.items.slice(0, 6).map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={chosen?.id === item.id}
                  onClick={() => setChosen(item)}
                  className={`flex w-full flex-col items-start rounded-[14px] border px-3.5 py-2.5 text-start transition-colors ${chosen?.id === item.id ? "border-mark bg-surface" : "border-line bg-surface hover:border-mark/40"}`}>
                  <span className="text-[14px] font-medium text-heading">
                    {item.brand} {item.name}
                  </span>
                  <span className="text-[12.5px] text-foreground-muted">
                    {item.variants.join(", ")} · {item.liveOffers === 1 ? "1 live offer" : `${item.liveOffers} live offers`} · {item.slug}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ))}
      <div className="flex flex-wrap gap-2">
        <Button kind="danger" disabled={!chosen} onClick={() => chosen && onMerge(chosen)}>
          {chosen ? `Merge into ${chosen.brand} ${chosen.name}` : "Merge"}
        </Button>
        <Button onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}
