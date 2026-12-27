"use client";

import { useAuth } from "@clerk/nextjs";
import { formatMad, formatMoroccanPhone, normalizeMoroccanPhone } from "@neem/marketplace";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";

import { CashIcon, PhoneIcon } from "@/components/icons";
import { useCartLines, useMounted, usePricedCart } from "@/lib/market/cart-store";
import { placeOrder } from "@/lib/market/checkout-store";
import { type Contact, readStored } from "@/lib/market/storage";

import { CartSkeleton, Totals } from "./cart";
import { useMarket } from "./context";
import { CARD, FIELD, Message, PRIMARY, Skeleton, TEXT_LINK, Thumb, TITLE } from "./parts";

/** One page to order (rule 5): who, where, what, then Place order. Cash on delivery only. */
export function CheckoutPage() {
  const { t, web, href, city } = useMarket();
  const mounted = useMounted();
  const lines = useCartLines();
  const priced = usePricedCart(city);
  if (!mounted) return <CartSkeleton />;
  if (lines.length === 0)
    return (
      <Message title={t("cart.emptyTitle")} body={t("cart.emptyBody")}>
        <Link href={href("/explore")} className={PRIMARY}>
          {t("cart.explore")}
        </Link>
      </Message>
    );
  if (priced.status === "error")
    return (
      <Message title={t("cart.loadFailed")}>
        <button type="button" onClick={priced.retry} className={PRIMARY}>
          {web("retry")}
        </button>
      </Message>
    );
  return <CheckoutForm priced={priced} />;
}

function CheckoutForm({ priced }: { priced: ReturnType<typeof usePricedCart> }) {
  const { t, locale, href, city, cityName, chooseDelivery } = useMarket();
  const { getToken } = useAuth();
  const router = useRouter();
  const lines = useCartLines();
  const [fields, setFields] = useState(() => {
    const saved = readStored<Contact>("contact");
    return { name: saved?.name ?? "", phone: saved ? formatMoroccanPhone(saved.phone) : "", address: saved?.address ?? "", note: "" };
  });
  const [tried, setTried] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  // A second tap while the next page opens is the same order.
  const sent = useRef(false);
  const cart = priced.status === "ready" ? priced.cart : null;
  const phone = normalizeMoroccanPhone(fields.phone);
  const tidy = (text: string) => text.trim().replace(/\s+/g, " ");
  const problems = { name: tidy(fields.name).length < 2, phone: phone === null, address: tidy(fields.address).length < 5 };
  const set = (key: keyof typeof fields) => (value: string) => setFields((all) => ({ ...all, [key]: value }));

  const submit = () => {
    setTried(true);
    const first = (["name", "phone", "address"] as const).find((key) => problems[key]);
    if (first) {
      form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    if (!cart?.orderable || sent.current) return;
    sent.current = true;
    placeOrder({ lines, total: cart.grandTotal, city, name: tidy(fields.name), phone: phone!, address: tidy(fields.address), note: tidy(fields.note), locale }, getToken);
    router.push(href("/checkout/placed"));
  };

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}>
      <h1 className={TITLE}>{t("checkout.title")}</h1>
      <div className="mt-5 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-8">
        <div className="space-y-4">
          <section className={`${CARD} space-y-4 p-5`}>
            <h2 className="text-[17px] font-semibold text-heading">{t("checkout.contact")}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field name="name" label={t("checkout.name")} value={fields.name} onChange={set("name")} autoComplete="name" maxLength={80} error={tried && problems.name ? t("checkout.nameError") : null} />
              <Field name="phone" label={t("checkout.phone")} hint={t("checkout.phoneHint")} value={fields.phone} onChange={set("phone")} type="tel" autoComplete="tel" placeholder="06 12 34 56 78" maxLength={24} error={tried && problems.phone ? t("checkout.phoneError") : null} />
            </div>
          </section>
          <section className={`${CARD} space-y-4 p-5`}>
            <h2 className="text-[17px] font-semibold text-heading">{t("checkout.delivery")}</h2>
            <div className="flex items-center justify-between gap-4 rounded-xl bg-surface-muted px-4 py-3">
              <p className="text-[15px] font-medium text-heading">
                <span className="block text-[13px] font-normal text-foreground-muted">{t("checkout.city")}</span>
                {cityName}
              </p>
              <button type="button" onClick={() => chooseDelivery()} className={`min-h-11 text-[14px] ${TEXT_LINK}`}>
                {t("checkout.change")}
              </button>
            </div>
            <Field name="address" label={t("checkout.address")} value={fields.address} onChange={set("address")} autoComplete="street-address" placeholder={t("checkout.addressPlaceholder")} maxLength={300} error={tried && problems.address ? t("checkout.addressError") : null} />
            <Field name="note" label={t("checkout.note")} value={fields.note} onChange={set("note")} autoComplete="off" placeholder={t("checkout.notePlaceholder")} maxLength={300} error={null} />
          </section>
          <section className={`${CARD} space-y-3 p-5 text-[14.5px] text-foreground`}>
            <h2 className="text-[17px] font-semibold text-heading">{t("checkout.paymentTitle")}</h2>
            <p className="flex items-center gap-3">
              <CashIcon className="shrink-0 text-mark" /> {t("checkout.paymentBody")}
            </p>
            <p className="flex items-center gap-3">
              <PhoneIcon className="shrink-0 text-mark" /> {t("checkout.callNote")}
            </p>
          </section>
        </div>

        <aside className={`${CARD} mt-4 p-5 lg:sticky lg:top-[calc(var(--bar)+16px)] lg:mt-0`}>
          <h2 className="text-[17px] font-semibold text-heading">{cart && cart.shops.length > 1 ? t("checkout.orders") : t("cart.summary")}</h2>
          {cart ? (
            <>
              <ul className="mt-3 divide-y divide-line border-b border-line">
                {cart.shops.map((shop) => (
                  <li key={shop.shop.slug} className="py-4 text-[14px]">
                    <p className="flex justify-between gap-4 font-semibold text-heading">
                      <span>{shop.shop.name}</span>
                      {cart.shops.length > 1 && <span>{formatMad(shop.total, locale)}</span>}
                    </p>
                    <ul className="mt-2.5 space-y-2.5">
                      {shop.lines.map((line) => (
                        <li key={line.offerVariantId} className="flex items-center gap-3">
                          <Thumb path={line.product.imagePath} icon={line.product.icon} size={48} />
                          <span className={`min-w-0 flex-1 leading-snug ${line.problem ? "text-danger" : "text-foreground"}`}>
                            <span dir="auto" className="line-clamp-2 rtl:text-right">
                              {line.product.name}
                            </span>
                            <span className="text-[13px] text-foreground-muted">
                              <bdi>{line.variantLabel}</bdi> · <bdi dir="ltr">{t("orders.quantity", { count: line.quantity })}</bdi>
                            </span>
                          </span>
                          <span className="shrink-0 text-heading">{formatMad(line.lineTotal, locale)}</span>
                        </li>
                      ))}
                    </ul>
                    {/* With one shop, the totals below say its delivery. */}
                    {(cart.shops.length > 1 || !shop.delivery.delivers) && (
                      <p className={`mt-2 text-[13px] ${shop.delivery.delivers ? "text-foreground-muted" : "font-medium text-danger"}`}>
                        {!shop.delivery.delivers
                          ? t("product.noDelivery", { city: cityName })
                          : shop.delivery.fee === 0
                            ? t("checkout.deliveryFree")
                            : t("checkout.deliveryFee", { fee: formatMad(shop.delivery.fee, locale) })}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
              <Totals subtotal={cart.subtotal} delivery={cart.deliveryTotal} total={cart.grandTotal} />
              {!cart.orderable && cart.pending === 0 && (
                <Link href={href("/cart")} className="mt-3 block text-[14px] font-semibold text-danger underline underline-offset-2 hover:no-underline">
                  {t("checkout.fixCart")}
                </Link>
              )}
            </>
          ) : (
            <div role="status" aria-label={t("cart.updating")} className="mt-4 space-y-3">
              <Skeleton className="h-12" />
              <Skeleton className="h-24" />
            </div>
          )}
          <button type="submit" disabled={!cart || !cart.orderable} className={`${PRIMARY} mt-4 w-full max-md:hidden`}>
            {t("checkout.place")}
          </button>
        </aside>
      </div>
      {/* On a phone, what to pay and the button stay in reach. */}
      <div className="h-16 md:hidden" />
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface px-4 pt-2.5 pb-[max(10px,env(safe-area-inset-bottom))] md:hidden">
        <div className="flex items-center gap-4">
          <p className="min-w-0 flex-1 text-[12.5px] text-foreground-muted">
            {t("cart.total")}
            <span className="block min-h-[22px] text-[17px] leading-tight font-semibold text-heading">{cart ? formatMad(cart.grandTotal, locale) : ""}</span>
          </p>
          <button type="submit" disabled={!cart || !cart.orderable} className={`${PRIMARY} flex-1`}>
            {t("checkout.place")}
          </button>
        </div>
      </div>
    </form>
  );
}

function Field({ name, label, hint, value, onChange, error, ...input }: { name: string; label: string; hint?: string; value: string; onChange: (value: string) => void; error: string | null } & Pick<React.InputHTMLAttributes<HTMLInputElement>, "type" | "autoComplete" | "placeholder" | "maxLength">) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[14px] font-medium text-heading">
        {label}
      </label>
      <input
        id={id}
        name={name}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error !== null}
        aria-describedby={error || hint ? `${id}-help` : undefined}
        // A phone number reads left to right in Arabic too, from the reading side.
        dir={input.type === "tel" && value ? "ltr" : undefined}
        className={`${FIELD} ${input.type === "tel" ? "rtl:text-right" : ""}`}
        {...input}
      />
      {(error || hint) && (
        <p id={`${id}-help`} className={`mt-1.5 text-[13px] ${error ? "font-medium text-danger" : "text-foreground-muted"}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
