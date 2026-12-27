"use client";

import { useState } from "react";

import { type AdminProduct, type AdminProductsResponse, formatDay, formatMad, formatWhen } from "@/lib/admin-api";
import { skinConcerns } from "@/lib/i18n/app/en";

import { useAdminChange, useAdminData, useView } from "./data";
import { SimulationShows } from "./focus";
import { textOf } from "./labels";
import { Actions, Block, Button, Choice, type Column, DataTable, Facts, failureText, Panel, Pill, ReasonForm, Thumb } from "./ui";

const PATH = "admin/products";
const SOURCES: Record<NonNullable<AdminProduct["ingredients"]>["source"], string> = {
  label: "read from the label",
  brand: "from the brand",
  seller: "typed by the shop",
  admin: "set by Neem",
};

const COLUMNS: Column<AdminProduct>[] = [
  {
    key: "name",
    label: "Product",
    render: (product) => (
      <span className="flex items-center gap-3">
        <Thumb src={product.images[0]?.url ?? null} />
        <span>
          <span className="font-medium text-heading">{product.name}</span>
          <span className="block text-[12.5px] text-foreground-muted">{product.brand.name}</span>
        </span>
      </span>
    ),
  },
  { key: "category", label: "Category", render: (product) => product.category || "—" },
  { key: "shop", label: "Shop", render: (product) => product.shop?.name ?? "—" },
  { key: "added", label: "Added", sort: (product) => product.createdAt, render: (product) => formatDay(product.createdAt), className: "whitespace-nowrap" },
  {
    key: "check",
    label: "To check",
    render: (product) => (
      <span className="flex flex-wrap gap-1">
        {product.brand.isNew && <Pill tone="warn">New brand</Pill>}
        {product.similar.length > 0 && <Pill tone="warn">Maybe a duplicate</Pill>}
        {!product.ingredients?.inci.length && <Pill tone="bad">No ingredient list</Pill>}
      </span>
    ),
  },
];

type Decision = { decision: "published"; simulation: "eligible" | "ineligible" } | { decision: "rejected"; note: string };

/**
 * New products (PLAN.md 7.2): what shops added waits here until an admin checks the shared data.
 * Publishing needs a Simulate decision (the AI only proposed one) and makes a new brand visible.
 */
export function ProductsAdmin() {
  const view = useView();
  const { data, error, reload } = useAdminData<AdminProductsResponse>(PATH);
  const selected = data?.products.find((product) => product.id === view.id) ?? null;
  return (
    <>
      <DataTable label="Products to review" columns={COLUMNS} rows={data?.products ?? null} loadFailed={error} onRetry={reload} selected={view.id} onOpen={(product) => view.open(product.id)} empty="No new products waiting for review." />
      {selected && <ProductPanel key={selected.id} product={selected} onClose={view.close} />}
    </>
  );
}

function ProductPanel({ product, onClose }: { product: AdminProduct; onClose: () => void }) {
  const change = useAdminChange();
  const [refusing, setRefusing] = useState(false);
  // Starts from the AI's proposal; the admin's choice is what counts.
  const [simulation, setSimulation] = useState<"eligible" | "ineligible">(product.simulation === "proposed_no" || product.simulation === "ineligible" ? "ineligible" : "eligible");
  const description = textOf(product.description);
  const decide = (body: Decision) => {
    onClose();
    void change<AdminProductsResponse>({
      path: `admin/products/${product.id}/review`,
      body,
      change: { path: PATH, to: (data) => ({ products: data.products.filter((item) => item.id !== product.id) }) },
      done: body.decision === "published" ? `${product.name} is published.` : `${product.name} was sent back with your note.`,
      failed: (err) => failureText(err, product.name),
      refresh: ["admin/catalog", "admin/brands", "admin/offers"],
    });
  };
  return (
    <Panel
      title={product.name}
      subtitle={`${product.brand.name} · ${product.category || "No category"}`}
      onClose={onClose}
      actions={
        refusing ? (
          <ReasonForm
            label="What should the shop change? They see this note."
            placeholder="e.g. The ingredient list doesn't match the photo of the label. Add a photo of the back of the pack."
            confirm="Send back"
            danger
            onConfirm={(note) => decide({ decision: "rejected", note })}
            onCancel={() => setRefusing(false)}
          />
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[13.5px] font-medium text-heading">
                Can buyers simulate it on their face?
                {product.simulation.startsWith("proposed_") && <span className="block font-normal text-foreground-muted">The AI proposed {product.simulation === "proposed_no" ? "no" : "yes"}</span>}
              </span>
              <Choice
                label="Can buyers simulate it?"
                value={simulation}
                onChange={setSimulation}
                options={[
                  { id: "eligible", label: "Yes" },
                  { id: "ineligible", label: "No" },
                ]}
              />
            </div>
            {simulation === "eligible" && <SimulationShows name={product.name} categoryId={product.categoryId} ingredients={product.ingredients?.inci ?? []} concerns={product.concerns} hint="Send it back, or publish it and set what it is for under Catalog, Edit." />}
            <Actions>
              <Button kind="primary" onClick={() => decide({ decision: "published", simulation })}>
                Publish
              </Button>
              <Button onClick={() => setRefusing(true)}>Send back</Button>
            </Actions>
          </div>
        )
      }>
      {product.images.length > 0 && (
        <div className="flex shrink-0 gap-2 overflow-x-auto">
          {product.images.map((image) => (
            <a key={image.full} href={image.full} target="_blank" rel="noreferrer" aria-label="Open the photo">
              <Thumb src={image.url} size={132} />
            </a>
          ))}
        </div>
      )}
      {product.similar.length > 0 && (
        <Block title="Already in the catalog?">
          <ul className="text-[13.5px] text-foreground">
            {product.similar.map((item) => (
              <li key={item.slug}>
                <a className="text-mark hover:underline" href={`/admin/catalog?q=${encodeURIComponent(item.slug)}`} target="_blank" rel="noreferrer">
                  {item.brand} {item.name}
                </a>
              </li>
            ))}
          </ul>
          <p className="text-[13px] text-foreground-muted">If it is the same product, send it back: the shop can then sell the existing one.</p>
        </Block>
      )}
      <Facts
        items={[
          ["Brand", product.brand.isNew ? `${product.brand.name} (new, visible once published)` : product.brand.name],
          ["Added", `${formatWhen(product.createdAt)}${product.shop ? ` by ${product.shop.name}` : ""}`],
          ["Shop's note", textOf(product.offerNote)],
        ]}
      />
      <Block title="Sizes and prices">
        <Facts items={product.variants.map((variant) => [variant.label, `${formatMad(variant.price)}${variant.compareAtPrice ? ` (was ${formatMad(variant.compareAtPrice)})` : ""}, ${variant.stock} in stock`])} />
      </Block>
      <Block title="Description">
        <p dir="auto" className="whitespace-pre-line text-[14px] leading-relaxed text-foreground">
          {description ?? "None."}
        </p>
      </Block>
      {(product.benefits.length > 0 || product.concerns.length > 0 || product.usage) && (
        <Block title="What the shop says it does">
          <Facts
            items={[
              ["Benefits", product.benefits.map((benefit) => textOf(benefit)).filter(Boolean).join(" · ") || null],
              ["Made for", product.concerns.map((concern) => (skinConcerns as Record<string, string>)[concern] ?? concern).join(", ") || null],
              ["How to use", product.usage ? textOf(product.usage) : null],
            ]}
          />
          <p className="text-[13px] text-foreground-muted">Check these against the photos of the pack. No medical claims.</p>
        </Block>
      )}
      <Block title={product.ingredients?.inci.length ? `Ingredients (${product.ingredients.inci.length}, ${SOURCES[product.ingredients.source]})` : "Ingredients"}>
        <p className="text-[13.5px] leading-relaxed text-foreground">{product.ingredients?.inci.length ? product.ingredients.inci.join(", ") : "No ingredient list."}</p>
      </Block>
    </Panel>
  );
}
