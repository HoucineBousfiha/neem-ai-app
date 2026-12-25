"use client";

import { useState } from "react";

import { AdminApiError, type AdminBrand, type AdminBrandsResponse, type AdminCategoriesResponse, type AdminCategoryRow, type AdminCitiesResponse, type AdminCity, type AdminNames, formatDay } from "@/lib/admin-api";

import { useAdminChange, useAdminData, useView } from "./data";
import { LANGUAGES, plural } from "./labels";
import { Actions, Button, Choice, type Column, DataTable, Facts, failureText, Field, inputClass, labelClass, Panel, Pill, SearchBox, Toolbar } from "./ui";

// The lists behind the app: brands, categories and cities. All are short, so the search is done here.

/** Matches in any language, accents or not ("Fes" finds "Fès"). */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const matches = (q: string, ...texts: (string | null | undefined)[]) => !q || texts.some((text) => text && plain(text).includes(plain(q)));
const allNames = (names: AdminNames) => Object.values(names);
const shownPill = (active: boolean) => <Pill tone={active ? "good" : "neutral"}>{active ? "Shown" : "Hidden"}</Pill>;

// ─── Brands ─────────────────────────────────────────────────────────────────────────────────────

const BRAND_COLUMNS: Column<AdminBrand>[] = [
  { key: "name", label: "Brand", sort: (brand) => brand.name, render: (brand) => <span className="font-medium text-heading">{brand.name}</span> },
  { key: "products", label: "Products", end: true, sort: (brand) => brand.products, render: (brand) => brand.products },
  { key: "offers", label: "Live offers", end: true, sort: (brand) => brand.offers, render: (brand) => brand.offers },
  { key: "added", label: "Added", sort: (brand) => brand.createdAt, render: (brand) => formatDay(brand.createdAt) },
  { key: "status", label: "Status", sort: (brand) => Number(brand.active), render: (brand) => shownPill(brand.active) },
];

export function BrandsAdmin() {
  const view = useView();
  const { data, error, reload } = useAdminData<AdminBrandsResponse>("admin/brands");
  const rows = data?.brands.filter((brand) => matches(view.q, brand.name)) ?? null;
  const selected = data?.brands.find((brand) => brand.id === view.id) ?? null;
  return (
    <div className="flex flex-col gap-4">
      <Toolbar>
        <SearchBox placeholder="Brand name" />
      </Toolbar>
      <DataTable label="Brands" columns={BRAND_COLUMNS} rows={rows} loadFailed={error} onRetry={reload} selected={view.id} onOpen={(brand) => view.open(brand.id)} empty={view.q ? `No brand matches "${view.q}".` : "No brands yet."} />
      {selected && <BrandPanel key={selected.id} brand={selected} onClose={view.close} />}
    </div>
  );
}

function BrandPanel({ brand, onClose }: { brand: AdminBrand; onClose: () => void }) {
  const change = useAdminChange();
  const [name, setName] = useState(brand.name);
  const [active, setActive] = useState(brand.active);
  const save = () => {
    const next = { ...brand, name: name.trim().replace(/\s+/g, " "), active };
    onClose();
    void change<AdminBrandsResponse>({
      path: `admin/brands/${brand.id}/edit`,
      body: { name: next.name, active },
      change: { path: "admin/brands", to: (data) => ({ brands: data.brands.map((item) => (item.id === brand.id ? next : item)) }) },
      done: `${next.name} is saved.`,
      failed: (err) => (err instanceof AdminApiError && err.code === "name_taken" ? `Another brand is already called ${next.name}.` : failureText(err, brand.name)),
      refresh: ["admin/catalog", "admin/offers"],
    });
  };
  return (
    <Panel title={brand.name} subtitle={`${plural(brand.products, "product")}, ${plural(brand.offers, "live offer")}`} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}>
        <Field label="Name">
          <input className={inputClass} required minLength={2} maxLength={60} value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <ShownChoice active={active} onChange={setActive} hint="A hidden brand isn't suggested in search or to shops adding a product. Its products stay on sale." />
        <SaveBar onCancel={onClose} />
      </form>
    </Panel>
  );
}

function ShownChoice({ active, onChange, hint }: { active: boolean; onChange: (active: boolean) => void; hint: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className={labelClass}>In the app</span>
      <Choice
        label="In the app"
        value={active ? "shown" : "hidden"}
        onChange={(value) => onChange(value === "shown")}
        options={[
          { id: "shown", label: "Shown" },
          { id: "hidden", label: "Hidden" },
        ]}
      />
      <p className="text-[12.5px] leading-relaxed text-foreground-muted">{hint}</p>
    </div>
  );
}

function SaveBar({ onCancel }: { onCancel: () => void }) {
  return (
    <Actions>
      <Button type="submit" kind="primary">
        Save
      </Button>
      <Button onClick={onCancel}>Cancel</Button>
    </Actions>
  );
}

// ─── Categories and cities: three names, a place in the list, shown or hidden ───────────────────

type Term = { names: { en: string; fr: string; ar: string }; sortOrder: number; active: boolean };

function TermForm({ start, hint, onSave, onCancel }: { start: { names: AdminNames; sortOrder: number; active: boolean }; hint: string; onSave: (term: Term) => void; onCancel: () => void }) {
  const [names, setNames] = useState({ en: start.names.en ?? "", fr: start.names.fr ?? "", ar: start.names.ar ?? "" });
  const [place, setPlace] = useState(String(start.sortOrder));
  const [active, setActive] = useState(start.active);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({ names: { en: names.en.trim(), fr: names.fr.trim(), ar: names.ar.trim() }, sortOrder: Number(place), active });
      }}>
      {(["en", "fr", "ar"] as const).map((locale) => (
        <Field key={locale} label={`Name in ${LANGUAGES[locale]}`}>
          <input className={inputClass} required maxLength={60} dir={locale === "ar" ? "rtl" : "ltr"} value={names[locale]} onChange={(event) => setNames({ ...names, [locale]: event.target.value })} />
        </Field>
      ))}
      <Field label="Place in the list (lowest first)">
        <input className={`${inputClass} w-28`} type="number" required min={0} max={9999} step={1} value={place} onChange={(event) => setPlace(event.target.value)} />
      </Field>
      <ShownChoice active={active} onChange={setActive} hint={hint} />
      <SaveBar onCancel={onCancel} />
    </form>
  );
}

const nameColumn = <T extends { names: AdminNames; id: string }>(label: string, indent?: (row: T) => boolean): Column<T> => ({
  key: "name",
  label,
  sort: (row) => row.names.en ?? row.id,
  render: (row) => <span className={`font-medium text-heading ${indent?.(row) ? "ps-5" : ""}`}>{row.names.en ?? row.id}</span>,
});
const frenchColumn = <T extends { names: AdminNames }>(): Column<T> => ({ key: "fr", label: "French", render: (row) => row.names.fr ?? "—" });
const arabicColumn = <T extends { names: AdminNames }>(): Column<T> => ({ key: "ar", label: "Arabic", render: (row) => <bdi lang="ar">{row.names.ar ?? "—"}</bdi> });

const CATEGORY_COLUMNS: Column<AdminCategoryRow>[] = [
  nameColumn("Category", (category) => category.parentId !== null),
  frenchColumn(),
  arabicColumn(),
  { key: "products", label: "Products", end: true, sort: (category) => category.products, render: (category) => category.products },
  { key: "place", label: "Place", end: true, sort: (category) => category.sortOrder, render: (category) => category.sortOrder },
  { key: "status", label: "Status", sort: (category) => Number(category.active), render: (category) => shownPill(category.active) },
];

/** Each parent, then its own children under it. */
function inTree(categories: AdminCategoryRow[]) {
  const ids = new Set(categories.map((category) => category.id));
  return categories.filter((category) => !category.parentId || !ids.has(category.parentId)).flatMap((parent) => [parent, ...categories.filter((child) => child.parentId === parent.id)]);
}

export function CategoriesAdmin() {
  const view = useView();
  const change = useAdminChange();
  const { data, error, reload } = useAdminData<AdminCategoriesResponse>("admin/categories");
  const rows = data ? inTree(data.categories).filter((category) => matches(view.q, ...allNames(category.names))) : null;
  const selected = data?.categories.find((category) => category.id === view.id) ?? null;
  const parent = selected?.parentId ? data?.categories.find((category) => category.id === selected.parentId) : null;
  const save = (category: AdminCategoryRow, term: Term) => {
    view.close();
    void change<AdminCategoriesResponse>({
      path: `admin/categories/${category.id}/edit`,
      body: term,
      change: { path: "admin/categories", to: (now) => ({ categories: now.categories.map((item) => (item.id === category.id ? { ...item, ...term } : item)).sort((a, b) => a.sortOrder - b.sortOrder) }) },
      done: `${term.names.en} is saved.`,
      failed: (err) => failureText(err, category.names.en ?? category.id),
      refresh: ["admin/catalog"],
    });
  };
  return (
    <div className="flex flex-col gap-4">
      <Toolbar>
        <SearchBox placeholder="Category" />
      </Toolbar>
      <DataTable label="Categories" columns={CATEGORY_COLUMNS} rows={rows} loadFailed={error} onRetry={reload} selected={view.id} onOpen={(category) => view.open(category.id)} empty={view.q ? `No category matches "${view.q}".` : "No categories yet."} />
      {selected && (
        <Panel key={selected.id} title={selected.names.en ?? selected.id} subtitle={[parent && `In ${parent.names.en}`, plural(selected.products, "product")].filter(Boolean).join(" · ")} onClose={view.close}>
          <TermForm start={selected} hint="A hidden category isn't offered in the app's lists or to shops adding a product. Its products stay on sale." onSave={(term) => save(selected, term)} onCancel={view.close} />
        </Panel>
      )}
    </div>
  );
}

const CITY_COLUMNS: Column<AdminCity>[] = [
  nameColumn("City"),
  frenchColumn(),
  arabicColumn(),
  { key: "region", label: "Region", sort: (city) => city.region ?? "", render: (city) => city.region ?? "—" },
  { key: "shops", label: "Shops delivering", end: true, sort: (city) => city.shops, render: (city) => city.shops },
  { key: "orders", label: "Orders", end: true, sort: (city) => city.orders, render: (city) => city.orders },
  { key: "status", label: "Status", sort: (city) => Number(city.active), render: (city) => shownPill(city.active) },
];

export function CitiesAdmin() {
  const view = useView();
  const change = useAdminChange();
  const { data, error, reload } = useAdminData<AdminCitiesResponse>("admin/cities");
  const rows = data?.cities.filter((city) => matches(view.q, city.region, ...allNames(city.names))) ?? null;
  const selected = data?.cities.find((city) => city.id === view.id) ?? null;
  const save = (city: AdminCity, term: Term) => {
    view.close();
    void change<AdminCitiesResponse>({
      path: `admin/cities/${city.id}/edit`,
      body: term,
      change: { path: "admin/cities", to: (now) => ({ cities: now.cities.map((item) => (item.id === city.id ? { ...item, ...term } : item)).sort((a, b) => a.sortOrder - b.sortOrder) }) },
      done: `${term.names.en} is saved.`,
      failed: (err) => failureText(err, city.names.en ?? city.id),
    });
  };
  return (
    <div className="flex flex-col gap-4">
      <Toolbar>
        <SearchBox placeholder="City or region" />
      </Toolbar>
      <DataTable label="Cities" columns={CITY_COLUMNS} rows={rows} loadFailed={error} onRetry={reload} selected={view.id} onOpen={(city) => view.open(city.id)} empty={view.q ? `No city matches "${view.q}".` : "No cities yet."} />
      {selected && (
        <Panel key={selected.id} title={selected.names.en ?? selected.id} subtitle={selected.region ?? undefined} onClose={view.close}>
          <Facts
            items={[
              ["Delivered by", plural(selected.shops, "shop")],
              ["Orders so far", selected.orders],
            ]}
          />
          <TermForm start={selected} hint="A hidden city can't be picked by buyers or added to a shop's delivery." onSave={(term) => save(selected, term)} onCancel={view.close} />
        </Panel>
      )}
    </div>
  );
}
