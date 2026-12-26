"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { useLive } from "@/lib/live";
import { ApiError, postInit, type ShopOrderDetail, type ShopOrdersResponse, type ShopOrderSummary } from "@/lib/seller/api";
import { pickLocalized } from "@/neem/shared/marketplace/localized";
import { formatMad } from "@/neem/shared/marketplace/money";
import type { OrderStatus } from "@/neem/shared/marketplace/order-status";
import { formatMoroccanPhone, telUrl, whatsappUrl } from "@/neem/shared/marketplace/phone";
import { RETURN_NOTE_MAX, SHOP_ANSWER_MS } from "@/neem/shared/marketplace/returns";
import {
  checkDecline,
  DECLINE_NOTE_MAX,
  hoursToConfirm,
  isOrderTab,
  isShopDeclineReason,
  type OrderTab,
  SHOP_DECLINE_REASONS,
  type ShopDeclineReason,
  shopActions,
} from "@/neem/shared/marketplace/seller-orders";

import { useNow } from "./clock";
import { formatDay, formatWhen, isClosed, LoadFailed, OrderStatusPill, PageHeader, ReturnStatusPill, Thumb } from "./parts";
import { useSeller, useShopData } from "./seller-context";

type ListState = { status: "loading" } | { status: "ready"; data: ShopOrdersResponse } | { status: "error" };
type DetailState = { status: "loading" } | { status: "ready"; order: ShopOrderDetail } | { status: "error"; notFound: boolean };

/**
 * The shop's orders on the web (PLAN.md 7.2, seller orders), as in the app: new ones to confirm
 * (oldest first, with the time left), those under way, finished ones. The chosen order opens beside
 * the list (under it on a phone) with the buyer, the items and the next step. Tab and order live in
 * the address, so a link opens the same view.
 */
export function SellerOrders() {
  const { t, w } = useSeller();
  const { api, setFresh } = useShopData();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tabParam = params.get("tab");
  const tab: OrderTab = isOrderTab(tabParam) ? tabParam : "new";
  const selected = params.get("order");
  const [list, setList] = useState<ListState>({ status: "loading" });

  const go = (next: { tab?: OrderTab; order?: string | null }) => {
    const search = new URLSearchParams();
    search.set("tab", next.tab ?? tab);
    const order = next.order === undefined ? selected : next.order;
    if (order) search.set("order", order);
    router.replace(`${pathname}?${search}`, { scroll: false });
  };

  // Read again when the tab changes, and after each move (the order may change tab).
  const [reload, setReload] = useState(0);
  const fetchList = useCallback(() => setReload((n) => n + 1), []);
  useEffect(() => {
    let gone = false;
    api<ShopOrdersResponse>(`my-shop/orders?tab=${tab}`)
      .then((data) => {
        if (gone) return;
        setList({ status: "ready", data });
        setFresh(data.counts.new);
      })
      .catch(() => !gone && setList((cur) => (cur.status === "ready" ? cur : { status: "error" })));
    return () => {
      gone = true;
    };
  }, [tab, api, setFresh, reload]);

  useLive((change) => {
    if (change === null || (change.scope === "shop" && change.what === "orders")) fetchList();
  });

  const counts = list.status === "ready" ? list.data.counts : null;
  const tabs: { id: OrderTab; label: string }[] = [
    { id: "new", label: t("market.sellerOrders.tabNew") },
    { id: "active", label: t("market.sellerOrders.tabActive") },
    { id: "done", label: t("market.sellerOrders.tabDone") },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("market.sellerOrders.title")} intro={w.ordersIntro} />
      <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
        <section className={`flex min-w-0 flex-col gap-4 xl:w-[400px] xl:shrink-0 ${selected ? "hidden xl:flex" : ""}`}>
          <div role="tablist" aria-label={t("market.sellerOrders.title")} className="border border-line bg-surface-muted flex w-fit max-w-full gap-1 overflow-x-auto rounded-full p-1">
            {tabs.map((item) => {
              const active = item.id === tab;
              const count = counts?.[item.id] ?? 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    if (item.id === tab) return;
                    setList({ status: "loading" });
                    go({ tab: item.id, order: null });
                  }}
                  className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[14px] font-medium transition-colors ${active ? "bg-surface text-heading shadow-sm" : "text-foreground-muted hover:text-heading"}`}>
                  {item.label}
                  {count > 0 && <span className="rounded-full bg-highlight px-2 py-0.5 text-[11.5px] font-semibold text-heading">{count}</span>}
                </button>
              );
            })}
          </div>
          {list.status === "loading" ? (
            <div aria-busy="true" aria-label={t("market.sellerOrders.loading")} className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-[84px] animate-pulse rounded-xl bg-surface-muted" />
              ))}
            </div>
          ) : list.status === "error" ? (
            <LoadFailed text={t("market.sellerOrders.loadFailed")} onRetry={() => (setList({ status: "loading" }), fetchList())} />
          ) : list.data.orders.length === 0 ? (
            <EmptyTab tab={tab} />
          ) : (
            <ul className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface">
              {list.data.orders.map((order, index) => (
                <li key={order.number} className={index > 0 ? "border-t border-line" : ""}>
                  <OrderRow order={order} selected={order.number === selected} onOpen={() => go({ order: order.number })} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="min-w-0 flex-1">
          {selected ? (
            <OrderDetail key={selected} number={selected} onClose={() => go({ order: null })} onChanged={fetchList} />
          ) : (
            <div className="hidden rounded-xl border border-dashed border-line p-10 text-center text-[14.5px] text-foreground-muted xl:block">{w.pickOrder}</div>
          )}
        </section>
      </div>
    </div>
  );
}

function EmptyTab({ tab }: { tab: OrderTab }) {
  const { t } = useSeller();
  const key = tab === "new" ? "New" : tab === "active" ? "Active" : "Done";
  return (
    <div className="flex flex-col gap-1.5 rounded-xl border border-dashed border-line p-8 text-center">
      <p className="text-[15px] font-semibold text-heading">{t(`market.sellerOrders.empty${key}`)}</p>
      <p className="text-[14px] text-foreground-muted">{t(`market.sellerOrders.empty${key}Body`)}</p>
    </div>
  );
}

/** Time left to confirm a placed order, urgent in its last 6 hours. */
function ConfirmChip({ placedAt }: { placedAt: string }) {
  const { t } = useSeller();
  const now = useNow();
  if (now === null) return null;
  const hours = hoursToConfirm(placedAt, new Date(now));
  const urgent = hours <= 6;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${urgent ? "bg-danger/10 text-danger" : "bg-highlight text-heading"}`}>
      <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
        <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M8 4.6V8l2.2 1.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      {hours === 0 ? t("market.sellerOrders.confirmDue") : t("market.sellerOrders.confirmWithin", { hours })}
    </span>
  );
}

export function OrderRow({ order, selected, onOpen, href }: { order: ShopOrderSummary; selected?: boolean; onOpen?: () => void; href?: string }) {
  const { t, locale } = useSeller();
  const body = (
    <>
      <Thumb imagePath={order.imagePath} icon={order.icon} size={52} />
      <span className="flex min-w-0 flex-1 flex-col gap-1 text-start">
        <span className="flex items-center justify-between gap-3">
          <span className="truncate text-[15px] font-semibold text-heading">{order.contactName}</span>
          <span className="shrink-0 text-[14.5px] font-semibold text-heading">{formatMad(order.total, locale)}</span>
        </span>
        <span className="truncate text-[13px] text-foreground-muted">
          {order.number} · {pickLocalized(order.city, locale)} · {t("market.sellerOrders.items", { count: order.itemCount })} · {formatDay(order.placedAt, locale)}
        </span>
        <span className="flex flex-wrap items-center gap-1.5">
          {order.confirmBy ? <ConfirmChip placedAt={order.placedAt} /> : <OrderStatusPill status={order.status} />}
          {order.returnStatus && <ReturnStatusPill status={order.returnStatus} />}
        </span>
      </span>
    </>
  );
  const box = `flex w-full items-center gap-3.5 px-4 py-3.5 transition-colors ${selected ? "bg-highlight/60" : "hover:bg-surface-muted"}`;
  return href ? (
    <Link href={href} className={box}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onOpen} aria-current={selected ? "true" : undefined} className={box}>
      {body}
    </button>
  );
}

/** Why a closed order closed: the buyer, the 48-hour limit, or the shop's reason. */
function closedReasonKey(reason: string | null) {
  if (reason === "buyer") return "market.sellerOrders.closed.buyer";
  if (reason === "timeout") return "market.sellerOrders.closed.timeout";
  if (isShopDeclineReason(reason)) return `market.sellerOrders.reason.${reason}`;
  return null;
}

type Ask = { kind: "decline"; to: "rejected" | "cancelled" } | { kind: "confirm"; to: "delivered" | "returned" } | { kind: "refuse_return" } | { kind: "refund" } | null;

function OrderDetail({ number, onClose, onChanged }: { number: string; onClose: () => void; onChanged: () => void }) {
  const { t, w, locale, say } = useSeller();
  const { api } = useShopData();
  const [state, setState] = useState<DetailState>({ status: "loading" });
  const [ask, setAsk] = useState<Ask>(null);

  const fetchOrder = useCallback(
    () =>
      api<ShopOrderDetail>(`my-shop/orders/${encodeURIComponent(number)}`)
        .then((order) => setState({ status: "ready", order }))
        // A reread that fails leaves the order shown.
        .catch((err: unknown) => {
          const notFound = err instanceof ApiError && err.status === 404;
          setState((now) => (now.status === "ready" && !notFound ? now : { status: "error", notFound }));
        }),
    [number, api],
  );
  // The buyer cancelled, or someone else of the shop moved it. While a change is being saved here, what is shown is newer.
  const saving = useRef(0);
  useLive((change) => {
    if (saving.current === 0 && (change === null || (change.scope === "shop" && change.what === "orders"))) void fetchOrder();
  });

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  if (state.status !== "ready") {
    return (
      <div className="flex flex-col gap-4">
        <CloseRow onClose={onClose} />
        {state.status === "loading" ? (
          <div aria-busy="true" aria-label={t("market.sellerOrders.loading")} className="flex flex-col gap-4">
            <div className="h-36 animate-pulse rounded-xl bg-surface-muted" />
            <div className="h-48 animate-pulse rounded-xl bg-surface-muted" />
          </div>
        ) : state.notFound ? (
          <div className="flex flex-col gap-1.5 rounded-xl border border-dashed border-line p-8 text-center">
            <p className="text-[15px] font-semibold text-heading">{t("market.sellerOrders.notFoundTitle")}</p>
            <p className="text-[14px] text-foreground-muted">{t("market.sellerOrders.notFoundBody")}</p>
          </div>
        ) : (
          <LoadFailed text={t("market.sellerOrders.loadFailed")} onRetry={() => (setState({ status: "loading" }), fetchOrder())} />
        )}
      </div>
    );
  }

  const order = state.order;
  const set = (next: ShopOrderDetail) => setState({ status: "ready", order: next });

  /** Moves the order at once; the save runs behind, and a failure puts it back (rule 6). */
  const move = (to: OrderStatus, extra: { reason?: ShopDeclineReason; note?: string } = {}) => {
    const before = order;
    setAsk(null);
    set({
      ...order,
      status: to,
      actions: shopActions(to),
      confirmBy: null,
      cancelReason: extra.reason ?? order.cancelReason,
      events: [...order.events, { status: to, actor: "shop", note: extra.note ?? null, at: new Date().toISOString() }],
    });
    say({ id: `order:${order.number}`, tone: "good", title: t(`market.sellerOrders.moved.${to}`) });
    saving.current++;
    api(`my-shop/orders/${encodeURIComponent(order.number)}/status`, postInit({ to, ...extra }))
      .finally(() => saving.current--)
      .then(onChanged)
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.code === "not_allowed") {
          say({ id: `order:${order.number}`, tone: "bad", title: t("market.sellerOrders.changedTitle"), body: t("market.sellerOrders.changedBody") });
          fetchOrder();
          onChanged();
          return;
        }
        set(before);
        say({ id: `order:${order.number}`, tone: "bad", title: t("market.sellerOrders.moveFailed"), body: w.retryBody, action: { label: t("market.myShop.tryAgain"), run: () => moveAgain(to, extra) } });
      });
  };
  // A retry from the banner, on the order as it is now.
  const moveAgain = (to: OrderStatus, extra: { reason?: ShopDeclineReason; note?: string }) => move(to, extra);

  const answerReturn = (decision: "accepted" | "refused" | "refunded", note?: string) => {
    const info = order.return;
    if (!info) return;
    const before = order;
    setAsk(null);
    const status = decision === "refunded" ? "refunded" : decision;
    set({ ...order, return: { ...info, status, shopNote: note ?? info.shopNote, canAnswer: false, canRefund: decision === "accepted" } });
    say({ id: `order:${order.number}`, tone: "good", title: t(`market.returns.moved.${decision}`) });
    const path = `my-shop/orders/${encodeURIComponent(order.number)}/return${decision === "refunded" ? "/refunded" : ""}`;
    saving.current++;
    api(path, postInit(decision === "refunded" ? {} : { decision, note }))
      .finally(() => saving.current--)
      .then(onChanged)
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.code === "not_allowed") {
          say({ id: `order:${order.number}`, tone: "bad", title: t("market.returns.moveFailed"), body: t("market.returns.changedBody") });
          fetchOrder();
          return;
        }
        set(before);
        say({ id: `order:${order.number}`, tone: "bad", title: t("market.returns.moveFailed"), body: w.retryBody, action: { label: t("market.myShop.tryAgain"), run: () => answerReturn(decision, note) } });
      });
  };

  const run = (to: OrderStatus) => {
    if (to === "rejected" || to === "cancelled") setAsk({ kind: "decline", to });
    else if (to === "delivered" || to === "returned") setAsk({ kind: "confirm", to });
    else move(to);
  };

  const closedKey = isClosed(order.status) ? closedReasonKey(order.cancelReason) : null;
  const { primary, secondary } = order.actions;
  const info = order.return;

  return (
    <div className="flex flex-col gap-4">
      <CloseRow onClose={onClose} />
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-[24px] font-semibold leading-tight text-heading">{t("market.sellerOrders.orderNumber", { number: order.number })}</h2>
            <span className="text-[13px] text-foreground-muted">{formatWhen(order.placedAt, locale)}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <OrderStatusPill status={order.status} />
            {order.confirmBy && <ConfirmChip placedAt={order.placedAt} />}
          </div>
        </div>
        <p className="text-[15px] leading-relaxed text-foreground">{t(`market.sellerOrders.explain.${order.status}`, { total: formatMad(order.total, locale) })}</p>
        {closedKey && <p className="text-[13.5px] text-foreground-muted">{t(closedKey)}</p>}
        {(primary || secondary) && (
          <div className="flex flex-col gap-3 border-t border-line pt-4">
            {!ask && (
              <div className="flex flex-wrap items-center gap-2.5">
                {primary && (
                  <button type="button" onClick={() => run(primary)} className="btn-primary min-h-11 rounded-full px-6 text-[15px] font-semibold">
                    {t(`market.sellerOrders.action.${primary}`)}
                  </button>
                )}
                {secondary && (
                  <button type="button" onClick={() => run(secondary)} className="min-h-11 rounded-full px-4 text-[14.5px] font-semibold text-danger transition-colors hover:bg-danger/10">
                    {t(`market.sellerOrders.action.${secondary}`)}
                  </button>
                )}
              </div>
            )}
            {ask?.kind === "decline" && <DeclineForm to={ask.to} onConfirm={(reason, note) => move(ask.to, { reason, ...(note ? { note } : {}) })} onCancel={() => setAsk(null)} />}
            {ask?.kind === "confirm" && (
              <Confirm
                title={t(`market.sellerOrders.${ask.to}Title`)}
                body={t(`market.sellerOrders.${ask.to}Body`, { total: formatMad(order.total, locale) })}
                confirm={t(`market.sellerOrders.${ask.to}Confirm`)}
                cancel={t("market.sellerOrders.notYet")}
                danger={ask.to === "returned"}
                onConfirm={() => move(ask.to)}
                onCancel={() => setAsk(null)}
              />
            )}
          </div>
        )}
      </Card>

      {info && (
        <Card title={t("market.returns.shopTitle")}>
          <div className="flex flex-wrap items-center gap-2">
            <ReturnStatusPill status={info.status} />
          </div>
          <p className="text-[15px] leading-relaxed text-foreground">{t(`market.returns.shopExplain.${info.status}`)}</p>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Fact label={t("market.returns.itemsSent")}>
              <ul className="flex flex-col gap-0.5">
                {info.items.map((line) => {
                  const item = order.items.find((candidate) => candidate.id === line.orderItemId);
                  return (
                    <li key={line.orderItemId}>
                      <bdi>{item ? `${item.name} · ${item.variant}` : "—"}</bdi> · {t("market.returns.quantityOf", { count: line.quantity, total: item?.quantity ?? line.quantity })}
                    </li>
                  );
                })}
              </ul>
            </Fact>
            <Fact label={t("market.returns.reasonLabel")}>{t(`market.returns.reason.${info.reason}`)}</Fact>
            {info.details && (
              <Fact label={t("market.returns.buyerSays")}>
                <span dir="auto">{info.details}</span>
              </Fact>
            )}
            {info.shopNote && (
              <Fact label={t("market.returns.yourAnswer")}>
                <span dir="auto">{info.shopNote}</span>
              </Fact>
            )}
            {info.adminNote && (
              <Fact label={t("market.returns.adminNote")}>
                <span dir="auto">{info.adminNote}</span>
              </Fact>
            )}
          </dl>
          {info.canAnswer && (
            <p className="text-[13.5px] font-medium text-danger">
              {t("market.returns.answerBy", { date: formatWhen(new Date(new Date(info.requestedAt).getTime() + SHOP_ANSWER_MS).toISOString(), locale) })}
            </p>
          )}
          {(info.canAnswer || info.canRefund) && (
            <div className="flex flex-col gap-3 border-t border-line pt-4">
              {!ask && info.canAnswer && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <button type="button" onClick={() => answerReturn("accepted")} className="btn-primary min-h-11 rounded-full px-6 text-[15px] font-semibold">
                    {t("market.returns.accept")}
                  </button>
                  <button type="button" onClick={() => setAsk({ kind: "refuse_return" })} className="min-h-11 rounded-full px-4 text-[14.5px] font-semibold text-danger transition-colors hover:bg-danger/10">
                    {t("market.returns.refuse")}
                  </button>
                </div>
              )}
              {!ask && info.canRefund && (
                <div>
                  <button type="button" onClick={() => setAsk({ kind: "refund" })} className="btn-primary min-h-11 rounded-full px-6 text-[15px] font-semibold">
                    {t("market.returns.refund")}
                  </button>
                </div>
              )}
              {ask?.kind === "refuse_return" && <RefuseReturnForm onConfirm={(note) => answerReturn("refused", note)} onCancel={() => setAsk(null)} />}
              {ask?.kind === "refund" && (
                <Confirm
                  title={t("market.returns.refundTitle")}
                  body={t("market.returns.refundBody")}
                  confirm={t("market.returns.refundConfirm")}
                  cancel={t("market.returns.notYet")}
                  onConfirm={() => answerReturn("refunded")}
                  onCancel={() => setAsk(null)}
                />
              )}
            </div>
          )}
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
        <Card title={t("market.sellerOrders.buyer")}>
          <div className="flex flex-col gap-0.5">
            <span className="text-[17px] font-semibold text-heading">{order.contactName}</span>
            <span dir="ltr" className="self-start text-[15px] text-foreground-muted">
              {formatMoroccanPhone(order.phone)}
            </span>
          </div>
          {order.callFirst && (order.status === "placed" || order.status === "confirmed") && (
            <div className="rounded-lg bg-[color:var(--neem-attention)]/15 px-4 py-3 text-[14px] leading-relaxed text-foreground">
              <p className="font-semibold text-heading">{t("market.sellerOrders.callFirstTitle")}</p>
              <p>{t("market.sellerOrders.callFirstBody")}</p>
            </div>
          )}
          <div className="flex flex-wrap gap-2.5">
            <a href={telUrl(order.phone)} className="border border-line bg-surface rounded-full px-4 py-2 text-[14px] font-semibold text-heading transition-colors hover:bg-surface-muted">
              {t("market.sellerOrders.call")}
            </a>
            <a
              href={whatsappUrl(order.phone, t("market.sellerOrders.whatsappText", { number: order.number }))}
              target="_blank"
              rel="noreferrer"
              className="border border-line bg-surface rounded-full px-4 py-2 text-[14px] font-semibold text-heading transition-colors hover:bg-surface-muted">
              {t("market.sellerOrders.whatsapp")}
            </a>
          </div>
          <div className="flex flex-col gap-2 border-t border-line pt-4 text-[14.5px] leading-relaxed">
            <p className="text-foreground">
              <bdi>{order.address}</bdi>, <bdi>{pickLocalized(order.city, locale)}</bdi>
            </p>
            {order.note && (
              <p className="text-foreground-muted">
                {t("market.sellerOrders.buyerNote")}: <span dir="auto">{order.note}</span>
              </p>
            )}
          </div>
        </Card>

        <Card title={t("market.sellerOrders.itemsTitle")}>
          <ul className="flex flex-col gap-3">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-center gap-3">
                <Thumb imagePath={item.imagePath} icon={item.icon} size={48} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[14.5px] font-semibold text-heading">{item.name}</span>
                  <span className="truncate text-[12.5px] text-foreground-muted">
                    {item.brand} · {item.variant} · {t("market.orders.quantity", { count: item.quantity })}
                  </span>
                </span>
                <span className="shrink-0 text-[14.5px] font-semibold text-heading">{formatMad(item.unitPrice * item.quantity, locale)}</span>
              </li>
            ))}
          </ul>
          <dl className="flex flex-col gap-1.5 border-t border-line pt-4 text-[14.5px]">
            <Row label={t("market.cart.subtotal")} value={formatMad(order.subtotal, locale)} />
            <Row label={t("market.cart.delivery")} value={order.deliveryFee === 0 ? t("market.product.deliveryFreeShort") : formatMad(order.deliveryFee, locale)} />
            <Row
              strong
              label={isClosed(order.status) || order.status === "delivered" ? t("market.sellerOrders.total") : t("market.sellerOrders.toCollect")}
              value={formatMad(order.total, locale)}
            />
          </dl>
        </Card>
      </div>

      <Card title={t("market.sellerOrders.history")}>
        <ol className="flex flex-col gap-3">
          {[...order.events].reverse().map((event, index) => (
            <li key={`${event.status}-${event.at}-${index}`} className="flex flex-col gap-0.5">
              <span className="text-[14.5px] font-medium text-heading">
                {t("market.sellerOrders.by", { step: t(`market.sellerOrders.step.${event.status}`), actor: t(`market.sellerOrders.actor.${event.actor}`) })}
              </span>
              <span className="text-[12.5px] text-foreground-muted">{formatWhen(event.at, locale)}</span>
              {event.note && (
                <span dir="auto" className="text-[14px] text-foreground">
                  {event.note}
                </span>
              )}
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}

function CloseRow({ onClose }: { onClose: () => void }) {
  const { w } = useSeller();
  return (
    <div className="xl:hidden">
      <button type="button" onClick={onClose} className="border border-line bg-surface flex items-center gap-1.5 rounded-full px-4 py-2 text-[14px] font-semibold text-heading hover:border-mark hover:bg-highlight">
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" className="rtl:-scale-x-100">
          <path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {w.close}
      </button>
    </div>
  );
}

function Card({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <article className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 md:p-6">
      {title && <h3 className="text-[20px] font-semibold text-heading">{title}</h3>}
      {children}
    </article>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-[12px] font-semibold text-foreground-muted">{label}</dt>
      <dd className="break-words text-[14px] text-foreground">{children}</dd>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className={strong ? "font-semibold text-heading" : "text-foreground-muted"}>{label}</dt>
      <dd className={strong ? "font-semibold text-heading" : "font-medium text-foreground"}>{value}</dd>
    </div>
  );
}

function Confirm({ title, body, confirm, cancel, danger, onConfirm, onCancel }: { title: string; body: string; confirm: string; cancel: string; danger?: boolean; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div role="group" aria-label={title} className="flex flex-col gap-3 rounded-xl bg-surface-muted p-4">
      <p className="text-[15px] font-semibold text-heading">{title}</p>
      <p className="text-[14px] leading-relaxed text-foreground-muted">{body}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          autoFocus
          onClick={onConfirm}
          className={danger ? "rounded-full border border-danger/40 px-4 py-2 text-[14px] font-semibold text-danger hover:bg-danger/10" : "btn-primary rounded-full px-4 py-2 text-[14px] font-semibold"}>
          {confirm}
        </button>
        <button type="button" onClick={onCancel} className="rounded-full border border-line bg-surface px-4 py-2 text-[14px] font-semibold text-heading hover:bg-surface-muted">
          {cancel}
        </button>
      </div>
    </div>
  );
}

/** Turning an order down or cancelling it: the reason ("Another reason" needs a few words) and a note. */
function DeclineForm({ to, onConfirm, onCancel }: { to: "rejected" | "cancelled"; onConfirm: (reason: ShopDeclineReason, note: string | null) => void; onCancel: () => void }) {
  const { t, w } = useSeller();
  const id = useId();
  const [reason, setReason] = useState<ShopDeclineReason | null>(null);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const check = checkDecline(to, reason, note);
  const problem = tried && !check.ok ? check.problem : null;
  return (
    <form
      className="flex flex-col gap-3 rounded-xl bg-surface-muted p-4"
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (check.ok && check.reason) onConfirm(check.reason, check.note);
      }}>
      <p className="text-[15px] font-semibold text-heading">{to === "cancelled" ? t("market.sellerOrders.cancelTitle") : t("market.sellerOrders.rejectTitle")}</p>
      <p className="text-[13.5px] text-foreground-muted">{t("market.sellerOrders.reasonHint")}</p>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="sr-only">{t("market.sellerOrders.reasonMissing")}</legend>
        {SHOP_DECLINE_REASONS.map((option) => (
          <label key={option} className={`flex cursor-pointer items-center gap-3 rounded-lg px-3.5 py-2.5 text-[14.5px] transition-colors ${reason === option ? "bg-highlight font-semibold text-heading" : "bg-surface text-heading hover:bg-surface/70"}`}>
            <input type="radio" name={`${id}-reason`} value={option} checked={reason === option} onChange={() => setReason(option)} className="accent-[var(--mark)]" />
            {t(`market.sellerOrders.reason.${option}`)}
          </label>
        ))}
      </fieldset>
      {problem === "reason" && <p className="text-[13px] text-danger">{t("market.sellerOrders.reasonMissing")}</p>}
      <label htmlFor={`${id}-note`} className="text-[13.5px] font-medium text-heading">
        {reason === "other" ? t("market.sellerOrders.noteOtherLabel") : t("market.sellerOrders.noteLabel")}
      </label>
      <textarea
        id={`${id}-note`}
        value={note}
        maxLength={DECLINE_NOTE_MAX}
        onChange={(event) => setNote(event.target.value)}
        placeholder={t("market.sellerOrders.notePlaceholder")}
        rows={2}
        dir="auto"
        className="resize-y rounded-lg border border-line bg-surface px-3.5 py-2.5 text-[14px] text-foreground outline-none placeholder:text-foreground-muted focus:border-mark"
      />
      {problem === "note" && <p className="text-[13px] text-danger">{t("market.sellerOrders.noteMissing")}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="rounded-full border border-danger/40 px-4 py-2 text-[14px] font-semibold text-danger transition-colors hover:bg-danger/10">
          {to === "cancelled" ? t("market.sellerOrders.confirmCancel") : t("market.sellerOrders.confirmReject")}
        </button>
        <button type="button" onClick={onCancel} className="rounded-full border border-line bg-surface px-4 py-2 text-[14px] font-semibold text-heading hover:bg-surface-muted">
          {w.cancel}
        </button>
      </div>
    </form>
  );
}

/** Refusing a return: the buyer sees the note, and can ask Neem to decide. */
function RefuseReturnForm({ onConfirm, onCancel }: { onConfirm: (note: string) => void; onCancel: () => void }) {
  const { t, w } = useSeller();
  const id = useId();
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const missing = tried && note.trim().length === 0;
  return (
    <form
      className="flex flex-col gap-3 rounded-xl bg-surface-muted p-4"
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (note.trim()) onConfirm(note.trim());
      }}>
      <p className="text-[15px] font-semibold text-heading">{t("market.returns.refuseTitle")}</p>
      <p className="text-[13.5px] text-foreground-muted">{t("market.returns.refuseHint")}</p>
      <label htmlFor={id} className="text-[13.5px] font-medium text-heading">
        {t("market.returns.refuseNoteLabel")}
      </label>
      <textarea
        id={id}
        autoFocus
        value={note}
        maxLength={RETURN_NOTE_MAX}
        onChange={(event) => setNote(event.target.value)}
        placeholder={t("market.returns.refusePlaceholder")}
        rows={3}
        dir="auto"
        className="resize-y rounded-lg border border-line bg-surface px-3.5 py-2.5 text-[14px] text-foreground outline-none placeholder:text-foreground-muted focus:border-mark"
      />
      {missing && <p className="text-[13px] text-danger">{t("market.returns.refuseNoteMissing")}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="rounded-full border border-danger/40 px-4 py-2 text-[14px] font-semibold text-danger transition-colors hover:bg-danger/10">
          {t("market.returns.refuseConfirm")}
        </button>
        <button type="button" onClick={onCancel} className="rounded-full border border-line bg-surface px-4 py-2 text-[14px] font-semibold text-heading hover:bg-surface-muted">
          {w.cancel}
        </button>
      </div>
    </form>
  );
}
