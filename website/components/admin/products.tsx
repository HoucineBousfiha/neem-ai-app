"use client";

import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useState } from "react";

import { type AdminProduct, type AdminProductsResponse, adminFetch, adminPost, formatMad, formatWhen } from "@/lib/admin-api";

import { Button, Card, Empty, Fact, type Flash, FlashBanner, failureText, ListSkeleton, LoadFailed, PageHeader, Pill, ReasonForm } from "./ui";

type Load = { status: "loading" } | { status: "ready"; items: AdminProduct[] } | { status: "error" };

const SOURCE_LABELS: Record<NonNullable<AdminProduct["ingredients"]>["source"], string> = {
  label: "read from the label",
  brand: "from the brand",
  seller: "typed by the shop",
  admin: "set by Neem",
};

/** The first language a text has, French first (Morocco's most shared written language). */
const textOf = (text: Partial<Record<"en" | "fr" | "ar", string>>) => text.fr ?? text.en ?? text.ar ?? null;

/**
 * New products (PLAN.md 7.2): products a shop added to the catalog wait here until an admin checks
 * the shared data. Publishing needs a Simulate decision (the AI only proposed one) and makes a brand
 * added with the product visible; sending back needs a note the shop sees.
 */
export function ProductsAdmin() {
  const { getToken } = useAuth();
  const [products, setProducts] = useState<Load>({ status: "loading" });
  const [flash, setFlash] = useState<Flash>(null);
  const say = (tone: "good" | "bad", text: string) => setFlash({ tone, text, id: Date.now() });

  const fetchProducts = useCallback(() => {
    adminFetch<AdminProductsResponse>("admin/products", getToken)
      .then((data) => setProducts({ status: "ready", items: data.products }))
      .catch(() => setProducts({ status: "error" }));
  }, [getToken]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const reload = () => {
    setProducts({ status: "loading" });
    fetchProducts();
  };

  /** Takes the product out of the list at once, sends the decision, and puts it back if it fails. */
  const decide = (product: AdminProduct, body: { decision: "published"; simulation: "eligible" | "ineligible" } | { decision: "rejected"; note: string }) => {
    setProducts((current) => (current.status === "ready" ? { status: "ready", items: current.items.filter((item) => item.id !== product.id) } : current));
    say("good", body.decision === "published" ? `${product.name} is published.` : `${product.name} was sent back with your note.`);
    adminPost(`admin/products/${product.id}/review`, getToken, body).catch((err: unknown) => {
      setProducts((current) => (current.status === "ready" ? { status: "ready", items: [product, ...current.items] } : current));
      say("bad", failureText(err, product.name));
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="New products" intro="Products shops added to the catalog. Check the shared data before buyers see it." />
      <FlashBanner key={flash?.id} flash={flash} onDone={() => setFlash(null)} />
      {products.status === "loading" ? (
        <ListSkeleton />
      ) : products.status === "error" ? (
        <LoadFailed what="The new products" onRetry={reload} />
      ) : products.items.length === 0 ? (
        <Empty text="No new products waiting for review." />
      ) : (
        <div className="flex flex-col gap-4">
          {products.items.map((product) => (
            <ProductCard key={product.id} product={product} onDecide={decide} />
          ))}
        </div>
      )}
    </div>
  );
}

function ProductCard({
  product,
  onDecide,
}: {
  product: AdminProduct;
  onDecide: (product: AdminProduct, body: { decision: "published"; simulation: "eligible" | "ineligible" } | { decision: "rejected"; note: string }) => void;
}) {
  const [refusing, setRefusing] = useState(false);
  // Starts from the AI's proposal; the admin's choice is what counts.
  const [simulation, setSimulation] = useState<"eligible" | "ineligible">(product.simulation === "proposed_no" || product.simulation === "ineligible" ? "ineligible" : "eligible");
  const description = textOf(product.description);
  const note = textOf(product.offerNote);
  return (
    <Card>
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-[22px] font-medium text-heading">{product.name}</h2>
          {product.brand.isNew && <Pill>New brand</Pill>}
        </div>
        <p className="text-[13px] text-foreground-muted">
          {product.brand.name} · {product.category || "No category"} · added {formatWhen(product.createdAt)}
          {product.shop && ` by ${product.shop.name}`}
        </p>
      </div>

      {product.images.length > 0 && (
        <div className="flex gap-3 overflow-x-auto pb-1">
          {product.images.map((image) => (
            <a key={image.full} href={image.full} target="_blank" rel="noreferrer" className="block shrink-0 overflow-hidden rounded-[16px] border border-line bg-surface-muted">
              {/* ImageKit already sizes it (w-600): opened as it is, not through the site's image loader. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.url} alt={product.name} className="size-40 object-contain" />
            </a>
          ))}
        </div>
      )}

      {description && <p className="max-w-[70ch] text-[14px] leading-relaxed text-foreground">{description}</p>}

      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Fact label="Sizes and prices">
          {product.variants.length === 0
            ? "—"
            : product.variants.map((variant) => (
                <span key={variant.label} className="block">
                  {variant.label} · {formatMad(variant.price)}
                  {variant.compareAtPrice && <span className="ms-1 text-foreground-subtle line-through">{formatMad(variant.compareAtPrice)}</span>}
                  <span className="ms-2 text-[12.5px] text-foreground-muted">{variant.stock} in stock</span>
                </span>
              ))}
        </Fact>
        <Fact label="Shop's note">{note ?? "—"}</Fact>
      </dl>

      <div className="flex flex-col gap-1.5">
        <span className="text-[11.5px] font-semibold uppercase tracking-[1px] text-foreground-subtle">
          Ingredients{product.ingredients && ` · ${product.ingredients.inci.length}, ${SOURCE_LABELS[product.ingredients.source]}`}
        </span>
        <p className="max-w-[90ch] text-[13.5px] leading-relaxed text-foreground">{product.ingredients && product.ingredients.inci.length > 0 ? product.ingredients.inci.join(", ") : "No ingredient list."}</p>
      </div>

      {product.similar.length > 0 && (
        <div className="rounded-[14px] bg-surface-muted px-4 py-3 text-[13.5px] text-foreground">
          <span className="font-semibold text-heading">Already in the catalog? </span>
          {product.similar.map((item, index) => (
            <span key={item.slug}>
              {index > 0 && ", "}
              {item.brand} {item.name}
            </span>
          ))}
          <span className="block text-[12.5px] text-foreground-muted">Send it back if it is the same product: the shop can then sell the existing one.</span>
        </div>
      )}

      {refusing ? (
        <ReasonForm
          label="What should the shop change? They see this note."
          placeholder="e.g. The ingredient list doesn't match the photo of the label. Add a photo of the back of the pack."
          confirm="Send back"
          danger
          onConfirm={(text) => onDecide(product, { decision: "rejected", note: text })}
          onCancel={() => setRefusing(false)}
        />
      ) : (
        <div className="flex flex-col gap-3">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-[13.5px] font-semibold text-heading">
              Can buyers simulate it on their face?
              {product.simulation.startsWith("proposed_") && <span className="ms-2 font-normal text-foreground-muted">AI proposed {product.simulation === "proposed_no" ? "no" : "yes"}</span>}
            </legend>
            <div role="radiogroup" className="flex w-fit gap-1 rounded-full border border-line bg-surface-muted p-1">
              {(["eligible", "ineligible"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={simulation === value}
                  onClick={() => setSimulation(value)}
                  className={`rounded-full px-4 py-1.5 text-[13.5px] font-medium transition-colors ${simulation === value ? "bg-surface text-heading shadow-sm" : "text-foreground-muted hover:text-heading"}`}>
                  {value === "eligible" ? "Yes" : "No"}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Button kind="primary" onClick={() => onDecide(product, { decision: "published", simulation })}>
              Publish
            </Button>
            <Button kind="danger" onClick={() => setRefusing(true)}>
              Send back
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
