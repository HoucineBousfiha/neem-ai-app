"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";

import { AdminApiError, type AdminCatalogProduct, type AdminCatalogResponse, type AdminCatalogTab, type AdminIngredientSource, formatDay, formatWhen } from "@/lib/admin-api";
import { parseInci } from "@/neem/shared/marketplace/listing";

import { say, useAdminChange, useAdminData, useView } from "./data";
import { concernName, ConcernPicker, SimulationShows } from "./focus";
import { LANGUAGES, plural, SIMULATION, textOf } from "./labels";
import { Actions, Block, Button, Choice, type Column, Copy, DataTable, Facts, failureText, Field, inputClass, labelClass, Panel, Pill, ReasonForm, SearchBox, Tabs, Thumb, Toolbar } from "./ui";

const TABS: { id: AdminCatalogTab; label: string }[] = [
  { id: "published", label: "Published" },
  { id: "hidden", label: "Hidden" },
];

const SOURCES: { id: AdminIngredientSource; label: string }[] = [
  { id: "label", label: "Read from the label" },
  { id: "brand", label: "From the brand" },
  { id: "seller", label: "Typed by a shop" },
  { id: "admin", label: "Set by Neem" },
];

const COLUMNS: Column<AdminCatalogProduct>[] = [
  {
    key: "name",
    label: "Product",
    sort: (product) => product.name,
    render: (product) => (
      <span className="flex items-center gap-3">
        <Thumb src={product.image} />
        <span>
          <span className="font-medium text-heading">{product.name}</span>
          <span className="block text-[12.5px] text-foreground-muted">{product.brand}</span>
        </span>
      </span>
    ),
  },
  { key: "category", label: "Category", sort: (product) => product.category, render: (product) => product.category },
  { key: "offers", label: "Offers", end: true, sort: (product) => product.liveOffers, render: (product) => product.liveOffers },
  { key: "orders", label: "Orders", end: true, sort: (product) => product.orders, render: (product) => product.orders },
  { key: "simulation", label: "Simulate", render: (product) => <Pill tone={SIMULATION[product.simulation].tone}>{SIMULATION[product.simulation].label}</Pill> },
  { key: "ingredients", label: "Ingredients", end: true, sort: (product) => product.ingredients?.inci.length ?? 0, render: (product) => product.ingredients?.inci.length ?? <Pill tone="bad">None</Pill> },
  { key: "updated", label: "Changed", sort: (product) => product.updatedAt, render: (product) => formatDay(product.updatedAt), className: "whitespace-nowrap" },
];

/** The edit as the server reads it (shared/marketplace/catalog-edit.ts). */
type EditBody = {
  name: string;
  categoryId: string;
  description: { en: string; fr: string; ar: string };
  ingredients: string;
  ingredientSource: AdminIngredientSource;
  concerns: string[];
  simulation: "eligible" | "ineligible";
};

const isMerged = (product: AdminCatalogProduct) => Boolean(product.reviewNote?.startsWith("Merged into "));

/** Catalog (PLAN.md 7.2): find a product, edit what every shop shares, hide it, or merge a duplicate. */
export function CatalogAdmin() {
  const view = useView();
  const tab = TABS.find((option) => option.id === view.tab)?.id ?? "published";
  const path = `admin/catalog?${new URLSearchParams({ tab, ...(view.q ? { q: view.q } : {}) })}`;
  const { data, error, reload } = useAdminData<AdminCatalogResponse>(path);
  const selected = data?.products.find((product) => product.id === view.id) ?? null;
  return (
    <div className="flex flex-col gap-4">
      <Toolbar>
        <Tabs tabs={TABS} current={tab} onChange={(id) => view.set({ tab: id === "published" ? null : id, id: null })} />
        <SearchBox placeholder="Product, brand or ingredient" />
      </Toolbar>
      <DataTable label="Catalog" columns={COLUMNS} rows={data?.products ?? null} loadFailed={error} onRetry={reload} selected={view.id} onOpen={(product) => view.open(product.id)} limit={200} empty={view.q ? `No ${tab} products match "${view.q}".` : tab === "hidden" ? "No hidden products." : "No published products yet."} />
      {selected && data && <ProductPanel key={selected.id} product={selected} categories={data.categories} path={path} onClose={view.close} />}
    </div>
  );
}

function ProductPanel({ product, categories, path, onClose }: { product: AdminCatalogProduct; categories: AdminCatalogResponse["categories"]; path: string; onClose: () => void }) {
  const change = useAdminChange();
  const [mode, setMode] = useState<"view" | "edit" | "hide" | "show" | "merge">("view");
  const description = textOf(product.description);
  const without = (data: AdminCatalogResponse) => ({ ...data, products: data.products.filter((item) => item.id !== product.id) });

  const save = (body: EditBody) => {
    const inci = parseInci(body.ingredients);
    const next: AdminCatalogProduct = {
      ...product,
      name: body.name.trim().replace(/\s+/g, " "),
      categoryId: body.categoryId,
      category: categories.find((category) => category.id === body.categoryId)?.name ?? body.categoryId,
      description: Object.fromEntries(Object.entries(body.description).flatMap(([locale, text]) => (text.trim() ? [[locale, text.trim()]] : []))),
      ingredients: inci.length > 0 ? { inci, source: body.ingredientSource } : null,
      concerns: body.concerns,
      simulation: body.simulation,
    };
    setMode("view");
    void change<AdminCatalogResponse>({
      path: `admin/catalog/${product.id}/edit`,
      body,
      change: { path, to: (data) => ({ ...data, products: data.products.map((item) => (item.id === product.id ? next : item)) }) },
      done: `${next.name} is saved.`,
      failed: (err) => (err instanceof AdminApiError && err.code === "name_taken" ? `${product.brand} already has a product named "${next.name}". If it's the same product, merge them instead.` : failureText(err, product.name)),
      refresh: ["admin/offers", "admin/categories"],
    });
  };

  const setVisibility = (action: "hide" | "show", reason: string) => {
    onClose();
    void change<AdminCatalogResponse>({
      path: `admin/catalog/${product.id}/action`,
      body: { action, reason },
      change: { path, to: without },
      done: action === "hide" ? `${product.name} is hidden from buyers, with its offers.` : `${product.name} is back in the catalog.`,
      failed: (err) => failureText(err, product.name),
      refresh: ["admin/offers"],
    });
  };

  // The duplicate leaves at once; then the message says what moved, or names the shops to ask first.
  const merge = (into: AdminCatalogProduct) => {
    const target = `${into.brand} ${into.name}`;
    onClose();
    say("good", `Merging ${product.name} into ${target}.`);
    void change<AdminCatalogResponse, { offersMoved: number; variantsMoved: number }>({
      path: `admin/catalog/${product.id}/merge`,
      body: { into: into.id },
      change: { path, to: without },
      done: (result) => `${product.name} is merged into ${target}: ${plural(result.offersMoved, "offer")} and ${plural(result.variantsMoved, "size")} moved. The duplicate is hidden.`,
      failed: (err) => {
        const shops = err instanceof AdminApiError && err.code === "conflict" && Array.isArray(err.body?.shops) ? (err.body.shops as string[]) : null;
        return shops ? `Not merged: ${shops.join(", ")} ${shops.length === 1 ? "sells" : "sell"} both products. Ask them to remove one offer, then merge.` : failureText(err, `Merging ${product.name}`);
      },
      refresh: ["admin/offers"],
    });
  };

  return (
    <Panel
      title={product.name}
      subtitle={`${product.brand} · ${product.category}`}
      onClose={onClose}
      actions={
        mode === "edit" ? undefined : mode === "hide" ? (
          <ReasonForm label="Why hide it? Buyers stop seeing it and its offers; shops keep their offers." placeholder="e.g. Discontinued by the brand" confirm="Hide product" danger onConfirm={(reason) => setVisibility("hide", reason)} onCancel={() => setMode("view")} />
        ) : mode === "show" ? (
          <ReasonForm label="Why show it again?" placeholder="e.g. Back on sale in Morocco" confirm="Show product" onConfirm={(reason) => setVisibility("show", reason)} onCancel={() => setMode("view")} />
        ) : mode === "merge" ? (
          <MergePicker product={product} onMerge={merge} onCancel={() => setMode("view")} />
        ) : (
          <Actions>
            <Button kind="primary" onClick={() => setMode("edit")}>
              Edit
            </Button>
            {!isMerged(product) && <Button onClick={() => setMode("merge")}>Merge a duplicate</Button>}
            {product.status === "published" ? (
              <Button kind="danger" onClick={() => setMode("hide")}>
                Hide
              </Button>
            ) : (
              <Button onClick={() => setMode("show")}>Show again</Button>
            )}
          </Actions>
        )
      }>
      {mode === "edit" ? (
        <EditForm product={product} categories={categories} onSave={save} onCancel={() => setMode("view")} />
      ) : (
        <>
          <Thumb src={product.image} size={132} />
          {product.reviewNote && <p className="text-[13.5px] text-foreground">{product.reviewNote}</p>}
          <Facts
            items={[
              ["Simulate", <Pill key="simulation" tone={SIMULATION[product.simulation].tone}>{SIMULATION[product.simulation].label}</Pill>],
              ["Made for", product.concerns.map(concernName).join(", ") || null],
              ["Sizes", product.variants.join(", ") || null],
              [
                "On sale",
                <Link key="offers" className="text-mark hover:underline" href={`/admin/offers?tab=all&q=${encodeURIComponent(product.slug)}`}>
                  {plural(product.liveOffers, "live offer")}
                </Link>,
              ],
              ["Orders", plural(product.orders, "order")],
              ["Changed", formatWhen(product.updatedAt)],
              ["Slug", <Copy key="slug" text={product.slug} />],
            ]}
          />
          {product.simulation === "eligible" && <SimulationShows name={product.name} categoryId={product.categoryId} ingredients={product.ingredients?.inci ?? []} concerns={product.concerns} hint="Edit the product and choose what it is for." />}
          <Block title="Description">
            <p dir="auto" className="whitespace-pre-line text-[14px] leading-relaxed text-foreground">
              {description ?? "None."}
            </p>
          </Block>
          <Block title={product.ingredients ? `Ingredients (${product.ingredients.inci.length})` : "Ingredients"}>
            <p className="text-[13.5px] leading-relaxed text-foreground">{product.ingredients ? product.ingredients.inci.join(", ") : "No ingredient list."}</p>
          </Block>
        </>
      )}
    </Panel>
  );
}

function EditForm({ product, categories, onSave, onCancel }: { product: AdminCatalogProduct; categories: AdminCatalogResponse["categories"]; onSave: (body: EditBody) => void; onCancel: () => void }) {
  const [body, setBody] = useState<EditBody>({
    name: product.name,
    categoryId: product.categoryId,
    description: { en: product.description.en ?? "", fr: product.description.fr ?? "", ar: product.description.ar ?? "" },
    ingredients: product.ingredients?.inci.join(", ") ?? "",
    ingredientSource: product.ingredients?.source ?? "label",
    concerns: product.concerns,
    simulation: product.simulation === "eligible" || product.simulation === "proposed_yes" ? "eligible" : "ineligible",
  });
  const set = <K extends keyof EditBody>(key: K, value: EditBody[K]) => setBody((current) => ({ ...current, [key]: value }));
  const count = parseInci(body.ingredients).length;
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(body);
      }}>
      <Field label="Name, without the brand">
        <input value={body.name} required minLength={2} maxLength={120} onChange={(event) => set("name", event.target.value)} className={inputClass} />
      </Field>
      <Field label="Category">
        <select value={body.categoryId} onChange={(event) => set("categoryId", event.target.value)} className={inputClass}>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </Field>
      {(["fr", "en", "ar"] as const).map((locale) => (
        <Field key={locale} label={`Description in ${LANGUAGES[locale]}`}>
          <textarea dir={locale === "ar" ? "rtl" : "ltr"} value={body.description[locale]} maxLength={1500} rows={3} onChange={(event) => set("description", { ...body.description, [locale]: event.target.value })} className={`${inputClass} resize-y`} />
        </Field>
      ))}
      <Field label={`Ingredients as on the label, separated by commas (${count})`}>
        <textarea value={body.ingredients} maxLength={4000} rows={4} onChange={(event) => set("ingredients", event.target.value)} placeholder="Aqua, Glycerin, Niacinamide…" className={`${inputClass} resize-y`} />
      </Field>
      {count > 0 && (
        <Field label="Where the ingredients come from">
          <select value={body.ingredientSource} onChange={(event) => set("ingredientSource", event.target.value as AdminIngredientSource)} className={inputClass}>
            {SOURCES.map((source) => (
              <option key={source.id} value={source.id}>
                {source.label}
              </option>
            ))}
          </select>
        </Field>
      )}
      <ConcernPicker value={body.concerns} onChange={(concerns) => set("concerns", concerns)} />
      <div className="flex flex-col gap-1.5">
        <span className={labelClass}>Can buyers simulate it on their face?</span>
        <Choice
          label="Can buyers simulate it?"
          value={body.simulation}
          onChange={(value) => set("simulation", value)}
          options={[
            { id: "eligible", label: "Yes" },
            { id: "ineligible", label: "No" },
          ]}
        />
      </div>
      {body.simulation === "eligible" && <SimulationShows name={body.name} categoryId={body.categoryId} ingredients={parseInci(body.ingredients)} concerns={body.concerns} hint="Choose what it is for above." />}
      {/* Always in reach: the form is longer than the panel. */}
      <div className="sticky -bottom-5 -mx-5 -mb-5 border-t border-line bg-surface px-5 py-4">
        <Actions>
          <Button type="submit" kind="primary">
            Save
          </Button>
          <Button onClick={onCancel}>Cancel</Button>
        </Actions>
      </div>
    </form>
  );
}

/** Finds the product that stays (published, not this one), then asks once before merging. */
function MergePicker({ product, onMerge, onCancel }: { product: AdminCatalogProduct; onMerge: (into: AdminCatalogProduct) => void; onCancel: () => void }) {
  // The duplicate's full name rarely matches the original word for word: start from the brand and the first word.
  const [query, setQuery] = useState(`${product.brand} ${product.name.split(" ")[0] ?? ""}`.trim());
  const [chosen, setChosen] = useState<AdminCatalogProduct | null>(null);
  const asked = useDeferredValue(query.trim());
  const { data, error } = useAdminData<AdminCatalogResponse>(asked.length >= 2 ? `admin/catalog?${new URLSearchParams({ tab: "published", q: asked })}` : null);
  const items = data?.products.filter((item) => item.id !== product.id).slice(0, 6);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13.5px] font-medium text-heading">Which product stays? Offers, sizes, orders, reviews and favorites move to it, and this one is hidden.</p>
      <input
        type="search"
        autoFocus
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setChosen(null);
        }}
        aria-label="Find the product that stays"
        maxLength={80}
        className={inputClass}
      />
      {error ? (
        <p className="text-[13.5px] text-danger">The search didn&apos;t load. Try again.</p>
      ) : items?.length === 0 ? (
        <p className="text-[13.5px] text-foreground-muted">No other published product matches.</p>
      ) : (
        <ul role="radiogroup" aria-label="Product that stays" className="flex flex-col gap-1">
          {items?.map((item) => (
            <li key={item.id}>
              <button type="button" role="radio" aria-checked={chosen?.id === item.id} onClick={() => setChosen(item)} className={`flex w-full cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-start ${chosen?.id === item.id ? "border-mark bg-highlight/50" : "border-line hover:bg-surface-muted"}`}>
                <Thumb src={item.image} />
                <span className="min-w-0">
                  <span className="block truncate text-[13.5px] font-medium text-heading">
                    {item.brand} {item.name}
                  </span>
                  <span className="block truncate text-[12.5px] text-foreground-muted">
                    {item.variants.join(", ") || "No sizes"} · {plural(item.liveOffers, "live offer")}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Actions>
        <Button kind="danger" disabled={!chosen} onClick={() => chosen && onMerge(chosen)}>
          {chosen ? `Merge into ${chosen.name}` : "Merge"}
        </Button>
        <Button onClick={onCancel}>Cancel</Button>
      </Actions>
    </div>
  );
}
