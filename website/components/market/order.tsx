"use client";

import { useAuth } from "@clerk/nextjs";
import { formatMad, formatMoroccanPhone, type OrderDetail, type OrderStatus, pickLocalized, SHOP_ANSWER_MS, telUrl, whatsappUrl } from "@neem/marketplace";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { ChatIcon, PhoneIcon } from "@/components/icons";
import { useLive, useWatch } from "@/lib/live";
import { ApiError, asGuest, marketFetch, twice } from "@/lib/market/api";

import { useMarket } from "./context";
import { formatDay } from "./dates";
import { Dialog } from "./dialog";
import { MessageShop } from "./message-shop";
import { OrderSteps } from "./order-steps";
import { isClosed, ReturnPill, StatusPill } from "./order-status";
import { CARD, Message, PRIMARY, SECONDARY, ShopLogo, Skeleton, Stars, TEXT_LINK, Thumb, TITLE } from "./parts";
import { ReturnForm } from "./return-form";
import { ReviewForm } from "./review-form";

const NUMBER = /^NM-[2-9A-HJ-NP-Z]{6}$/;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const STEPS: OrderStatus[] = ["placed", "confirmed", "shipped", "delivered"];
/** The order wasn't confirmed in time (order-jobs in the API). */
const TIMEOUT = "timeout";

export type Send = (change: (order: OrderDetail) => OrderDetail, request: { path: string; method: string; json?: unknown }, failed: (err: unknown) => void) => void;

/** One order: a guest's private link (its token), or a signed-in buyer's by its number. */
export function OrderPage({ reference }: { reference: string }) {
  const { t, web, href, requireAccount } = useMarket();
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const member = NUMBER.test(reference);
  const known = member || TOKEN.test(reference);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [problem, setProblem] = useState<"missing" | "failed" | null>(known ? null : "missing");
  const path = member ? `orders/${reference}` : `marketplace/orders/${reference}`;

  const load = useCallback(async () => {
    try {
      setOrder(await twice(() => marketFetch<OrderDetail>(path, member ? getToken : asGuest)));
      setProblem(null);
    } catch (err) {
      setProblem(err instanceof ApiError && (err.status === 404 || err.status === 403) ? "missing" : "failed");
    }
  }, [path, member, getToken]);

  const ready = known && (!member || (isLoaded && isSignedIn));
  useEffect(() => {
    // The state changes once the answer is in.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ready) void load();
  }, [ready, load]);

  // The shop moved it on, or it changed on the phone. A change being saved here reads it again itself.
  const saving = useRef(0);
  useWatch(!member && known ? [`order:${reference}`] : []);
  useLive((change) => {
    if (!ready || saving.current > 0) return;
    if (change === null || change.scope === "order" || (member && change.scope === "me" && change.what === "orders")) void load();
  });

  // Shows the change at once, saves it, then reads the order as it is; a failure puts it back (rule 6).
  const send: Send = (change, request, failed) => {
    if (!order) return;
    setOrder(change(order));
    saving.current++;
    void twice(() => marketFetch(`${path}/${request.path}`, member ? getToken : asGuest, { method: request.method, json: request.json }))
      .then(load)
      .catch((err: unknown) => {
        setOrder(order);
        failed(err);
        if (err instanceof ApiError && err.status === 409) void load();
      })
      .finally(() => saving.current--);
  };

  if (member && isLoaded && !isSignedIn)
    return (
      <Message title={web("orders")} body={web("signInOrders")}>
        <button type="button" onClick={() => requireAccount({ kind: "orders" })} className={PRIMARY}>
          {web("signIn")}
        </button>
      </Message>
    );
  if (order) return <OrderView order={order} send={send} guest={!member} />;
  if (problem === "missing")
    return (
      <Message title={t("orders.notFoundTitle")} body={t("orders.notFoundBody")}>
        <Link href={href("/orders")} className={PRIMARY}>
          {web("orders")}
        </Link>
      </Message>
    );
  if (problem === "failed")
    return (
      <Message title={t("orders.loadFailed")} body={web("offline")}>
        <button
          type="button"
          onClick={() => {
            setProblem(null);
            void load();
          }}
          className={PRIMARY}>
          {web("retry")}
        </button>
      </Message>
    );
  return (
    <div role="status" aria-label={t("orders.loading")} className="mx-auto max-w-[1120px]">
      <Skeleton className="h-9 w-64" />
      <div className="mt-8 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-52 rounded-xl" />
      </div>
    </div>
  );
}

const Card = ({ title, children }: { title?: string; children: React.ReactNode }) => (
  <section className={`${CARD} p-4 sm:p-5`}>
    {title && <h2 className="mb-3 text-[17px] font-semibold text-heading">{title}</h2>}
    {children}
  </section>
);

function OrderView({ order, send, guest }: { order: OrderDetail; send: Send; guest: boolean }) {
  const { t, web, locale, href, notify, report } = useMarket();
  const [asking, setAsking] = useState<"cancel" | "dispute" | "review" | "return" | null>(null);
  const close = () => setAsking(null);
  const { shop } = order;
  const id = `order:${order.number}`;

  const cancel = () => {
    close();
    notify({ id, tone: "good", title: web("cancelled") });
    send(
      (before) => ({ ...before, status: "cancelled", cancelReason: "buyer", canCancel: false, times: { ...before.times, closed: new Date().toISOString() } }),
      { path: "cancel", method: "POST" },
      (err) => notify({ id, tone: "bad", title: t("orders.cancelFailedTitle"), body: err instanceof ApiError && err.status === 409 ? t("orders.cancelTooLate") : t("orders.cancelFailed") }),
    );
  };
  const dispute = () => {
    close();
    notify({ id, tone: "good", title: t("returns.disputed"), body: t("returns.disputedBody") });
    send(
      (before) => ({ ...before, canDispute: false, return: before.return && { ...before.return, status: "disputed", disputedAt: new Date().toISOString() } }),
      { path: "return/dispute", method: "POST" },
      (err) => notify({ id, tone: "bad", title: t("returns.disputeFailed"), body: err instanceof ApiError && err.status === 409 ? t("returns.disputeNotAllowed") : t("returns.failed") }),
    );
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      notify({ id: "copy", tone: "good", title: web("linkCopied"), body: web("linkCopiedBody") });
    } catch {
      notify({ id: "copy", tone: "bad", title: web("copyFailed") });
    }
  };

  return (
    <div className="mx-auto max-w-[1120px]">
      <h1 className={TITLE}>{t("orders.orderNumber", { number: `\u2066${order.number}\u2069` })}</h1>
      <p className="mt-1 text-[14px] text-foreground-muted">{t("orders.placedOn", { date: formatDay(order.placedAt, locale) })}</p>
      <div className="mt-5 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
        <div className="min-w-0 space-y-4">
          <Status order={order} guest={guest} />

          {/* The routine is made in the app, from what was delivered to the account (PLAN.md 7.15). */}
          {order.status === "delivered" && !guest && (
            <Card title={web("day0Title")}>
              <p className="-mt-2 text-[14px] leading-relaxed text-foreground-muted">{web("day0Body")}</p>
              <a href={`neemaiapp://orders/${order.number}`} className={`${SECONDARY} mt-4 w-full pointer-fine:hidden`}>
                {web("openApp")}
              </a>
              <Link href={href("/#download")} className={`mt-1 inline-flex min-h-11 items-center text-[14px] pointer-coarse:hidden ${TEXT_LINK}`}>
                {web("getApp")}
              </Link>
            </Card>
          )}

          {order.shopRating === null
            ? order.canReview && (
                <Card title={t("reviews.ask")}>
                  <p className="-mt-2 text-[14px] text-foreground-muted">{t("reviews.cardHint")}</p>
                  <button type="button" onClick={() => setAsking("review")} className={`${PRIMARY} mt-4`}>
                    {t("reviews.rate")}
                  </button>
                </Card>
              )
            : (
                <Card title={t("reviews.cardTitle")}>
                  <ul className="space-y-2 text-[14.5px] text-foreground">
                    {[...order.items.flatMap((item) => (item.review ? [{ id: item.id, name: item.name, rating: item.review.rating }] : [])), { id: "shop", name: shop.name, rating: order.shopRating }].map((line) => (
                      <li key={line.id} className="flex items-center justify-between gap-4">
                        <span className="truncate" dir="auto">
                          {line.name}
                        </span>
                        <Stars value={line.rating} label={t("reviews.starsOf", { count: line.rating })} />
                      </li>
                    ))}
                  </ul>
                  {order.canReview && (
                    <button type="button" onClick={() => setAsking("review")} className={`${SECONDARY} mt-4`}>
                      {t("reviews.edit")}
                    </button>
                  )}
                </Card>
              )}

          {(order.reviewBlocked || order.ownShop) && (
            <Card title={t(order.ownShop ? "reviews.ownShopTitle" : "reviews.blockedTitle")}>
              <p className="-mt-2 text-[14px] text-foreground-muted">{t(order.ownShop ? "reviews.ownShopBody" : "reviews.blockedBody")}</p>
              <button type="button" onClick={() => report({ kind: "general", subject: null })} className={`mt-1 min-h-11 text-[14px] ${TEXT_LINK}`}>
                {t("reviews.blockedMistake")}
              </button>
            </Card>
          )}

          {order.return ? (
            <Card title={t("returns.cardTitle")}>
              <ReturnDetails order={order} info={order.return} />
              {order.canDispute && (
                <button type="button" onClick={() => setAsking("dispute")} className={`${SECONDARY} mt-4`}>
                  {t("returns.dispute")}
                </button>
              )}
            </Card>
          ) : (
            order.canReturn && (
              <Card title={t("returns.askTitle")}>
                <p className="-mt-2 text-[14px] leading-relaxed text-foreground-muted">{t("returns.askHint", { date: order.returnUntil ? formatDay(order.returnUntil, locale) : "" })}</p>
                <button type="button" onClick={() => setAsking("return")} className={`${SECONDARY} mt-4`}>
                  {t("returns.ask")}
                </button>
              </Card>
            )
          )}

          <Card title={t("orders.items")}>
            <ul className="divide-y divide-line">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0 sm:gap-4 max-[359px]:flex-wrap">
                  <Thumb path={item.imagePath} icon={item.icon} size={60} />
                  <div className="min-w-0 flex-1">
                    {item.productSlug ? (
                      <Link href={href(`/products/${item.productSlug}`)} className="text-[15px] font-medium text-heading hover:underline">
                        <bdi>{item.name}</bdi>
                      </Link>
                    ) : (
                      <p className="text-[15px] font-medium text-heading">
                        <bdi>{item.name}</bdi>
                      </p>
                    )}
                    <p className="text-[13px] text-foreground-muted">
                      {item.brand} · <bdi>{item.variant}</bdi> · <bdi dir="ltr">{t("orders.quantity", { count: item.quantity })}</bdi>
                    </p>
                  </div>
                  <p className="text-[15px] font-semibold text-heading">{formatMad(item.unitPrice * item.quantity, locale)}</p>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="space-y-4 lg:sticky lg:top-[calc(var(--bar)+16px)]">
          <Card>
            <dl className="space-y-2 text-[14.5px] [&>div]:flex [&>div]:justify-between [&>div]:gap-4">
              <div>
                <dt>{t("cart.subtotal")}</dt>
                <dd>{formatMad(order.subtotal, locale)}</dd>
              </div>
              <div>
                <dt>{t("cart.delivery")}</dt>
                <dd>{order.deliveryFee === 0 ? t("product.deliveryFreeShort") : formatMad(order.deliveryFee, locale)}</dd>
              </div>
              <div className="border-t border-line pt-3 text-[16px] font-semibold text-heading">
                <dt>{t(isClosed(order.status) || order.status === "delivered" ? "cart.total" : "placed.payOnDelivery")}</dt>
                <dd>{formatMad(order.total, locale)}</dd>
              </div>
            </dl>
          </Card>

          <Card title={t("checkout.delivery")}>
            <address className="text-[14.5px] leading-relaxed text-foreground not-italic">
              <span className="block font-semibold text-heading">{order.contactName}</span>
              <bdi dir="ltr">{formatMoroccanPhone(order.phone)}</bdi>
              <span className="block">
                <bdi>{order.address}</bdi>, {pickLocalized(order.city, locale)}
              </span>
            </address>
          </Card>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {order.canCancel && (
              <button type="button" onClick={() => setAsking("cancel")} className={`${SECONDARY} text-danger hover:border-danger! hover:bg-danger/10!`}>
                {t("orders.cancel")}
              </button>
            )}
            {guest && (
              <button type="button" onClick={copy} className={SECONDARY}>
                {web("copyLink")}
              </button>
            )}
            {order.canCancel && <p className="text-[13.5px] text-foreground-muted">{t("orders.cancelHint")}</p>}
          </div>
        </div>
      </div>

      <Question open={asking === "cancel"} title={t("orders.cancelTitle")} body={t("orders.cancelBody", { shop: shop.name })} no={t("orders.keep")} yes={t("orders.cancel")} onNo={close} onYes={cancel} />
      <Question open={asking === "dispute"} title={t("returns.disputeTitle")} body={t("returns.disputeBody", { shop: shop.name })} no={t("returns.keep")} yes={t("returns.disputeConfirm")} onNo={close} onYes={dispute} />
      <Dialog wide open={asking === "review"} onClose={close} title={t(order.shopRating === null ? "reviews.title" : "reviews.editTitle")}>
        <ReviewForm order={order} send={send} onDone={close} />
      </Dialog>
      <Dialog wide open={asking === "return"} onClose={close} title={t("returns.sheetTitle")}>
        <ReturnForm order={order} send={send} onDone={close} />
      </Dialog>
    </div>
  );
}

function Question({ open, title, body, no, yes, onNo, onYes }: { open: boolean; title: string; body: string; no: string; yes: string; onNo: () => void; onYes: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={onNo}
      title={title}
      footer={
        <div className="flex gap-3">
          <button type="button" onClick={onNo} className={`${SECONDARY} flex-1`}>
            {no}
          </button>
          <button type="button" onClick={onYes} className={`${PRIMARY} flex-1`}>
            {yes}
          </button>
        </div>
      }>
      <p className="text-[15px] leading-relaxed text-foreground">{body}</p>
    </Dialog>
  );
}

/** Where the order is, in words, the steps it went through, and the shop to ask. */
function Status({ order, guest }: { order: OrderDetail; guest: boolean }) {
  const { t, locale, href } = useMarket();
  const { status, times, shop } = order;
  const closed = isClosed(status);
  const when: Record<OrderStatus, string | null> = { placed: times.placed, confirmed: times.confirmed, shipped: times.shipped, delivered: times.delivered, cancelled: times.closed, rejected: times.closed, returned: times.closed };
  const steps = closed ? [...STEPS.filter((step) => when[step] !== null), status] : STEPS;
  const current = closed ? status : steps.filter((step) => when[step] !== null).at(-1);
  return (
    <Card>
      <StatusPill status={status} />
      <p className="mt-2.5 text-[15px] leading-relaxed text-foreground">
        {status === "cancelled" && order.cancelReason === TIMEOUT
          ? t("orders.explainTimeout")
          : t(`orders.explain.${status}`, { phone: `\u2066${formatMoroccanPhone(order.phone).replaceAll(" ", "\u00A0")}\u2069`, total: formatMad(order.total, locale) })}
      </p>
      <div className="mt-5">
        <OrderSteps
          current={current}
          ended={closed}
          steps={steps.map((step, index) => ({ status: step, label: t(`orders.step.${step}`), date: when[step] && formatDay(when[step], locale), done: when[step] !== null || (closed && index === steps.length - 1) }))}
        />
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-3 border-t border-line pt-4">
        <Link href={href(`/shops/${shop.slug}`)} className="flex min-w-0 items-center gap-3 text-[16px] font-semibold text-heading hover:underline max-sm:w-full sm:me-auto">
          <ShopLogo name={shop.name} path={shop.logoPath} size={40} />
          <span className="truncate">{shop.name}</span>
        </Link>
        {!guest && <MessageShop shop={shop} about={{ kind: "order", number: order.number }} className="max-sm:flex-1 max-sm:px-3" />}
        {shop.phone && (
          <a href={telUrl(shop.phone)} aria-label={t("shopPage.callShop", { shop: shop.name })} className={`${SECONDARY} max-sm:flex-1 max-sm:px-3`}>
            <PhoneIcon size={17} /> {t("shopPage.call")}
          </a>
        )}
        {shop.whatsapp && (
          <a href={whatsappUrl(shop.whatsapp, t("placed.whatsappText", { number: order.number }))} target="_blank" rel="noopener noreferrer" aria-label={t("shopPage.whatsappShop", { shop: shop.name })} className={`${SECONDARY} max-sm:flex-1 max-sm:px-3`}>
            <ChatIcon size={17} /> {t("shopPage.whatsapp")}
          </a>
        )}
      </div>
    </Card>
  );
}

function ReturnDetails({ order, info }: { order: OrderDetail; info: NonNullable<OrderDetail["return"]> }) {
  const { t, locale } = useMarket();
  const shop = order.shop.name;
  const note = (label: string, text: string) => (
    <div className="mt-3 rounded-lg bg-surface-muted px-4 py-3">
      <p className="text-[12.5px] text-foreground-muted">{label}</p>
      <p dir="auto">{text}</p>
    </div>
  );
  return (
    <div className="text-[14.5px] leading-relaxed text-foreground">
      <ReturnPill status={info.status} />
      <p className="mt-2">{t(`returns.buyerExplain.${info.status}`, { shop })}</p>
      <p className="mt-3 text-[12.5px] text-foreground-muted">{t("returns.itemsSent")}</p>
      <ul>
        {info.items.map((sent) => {
          const line = order.items.find((item) => item.id === sent.orderItemId);
          return (
            line && (
              <li key={sent.orderItemId}>
                <bdi>{line.name}</bdi> · <bdi>{line.variant}</bdi> · {t("orders.quantity", { count: sent.quantity })}
              </li>
            )
          );
        })}
      </ul>
      <p className="mt-2 font-medium text-heading">{t(`returns.reason.${info.reason}`)}</p>
      {info.details && <p dir="auto">{info.details}</p>}
      {info.shopNote && note(t("returns.shopNote", { shop }), info.shopNote)}
      {info.adminNote && note(t("returns.adminNote"), info.adminNote)}
      {info.status === "requested" && !order.canDispute && (
        <p className="mt-3 text-[13.5px] text-foreground-muted">{t("returns.disputeWait", { shop, date: formatDay(new Date(new Date(info.requestedAt).getTime() + SHOP_ANSWER_MS).toISOString(), locale) })}</p>
      )}
    </div>
  );
}
