"use client";

import { checkReturnRequest, type OrderDetail, RETURN_DETAILS_MAX, RETURN_REASONS, type ReturnReason } from "@neem/marketplace";
import { useState } from "react";

import { ApiError } from "@/lib/market/api";

import { useMarket } from "./context";
import type { Send } from "./order";
import { FIELD, PRIMARY, Thumb } from "./parts";
import { Quantity } from "./quantity";

/** Asking for a return: which products, why, and a few words for the shop. */
export function ReturnForm({ order, send, onDone }: { order: OrderDetail; send: Send; onDone: () => void }) {
  const { t, notify } = useMarket();
  // How many of each line go back (0: not this one). A single line starts chosen.
  const [counts, setCounts] = useState<Record<string, number>>(() => Object.fromEntries(order.items.map((item) => [item.id, order.items.length === 1 ? item.quantity : 0])));
  const [reason, setReason] = useState<ReturnReason | null>(null);
  const [details, setDetails] = useState("");
  const [tried, setTried] = useState(false);
  const check = checkReturnRequest(
    { items: order.items.filter((item) => counts[item.id]! > 0).map((item) => ({ orderItemId: item.id, quantity: counts[item.id] })), reason, details },
    order.items,
  );
  const problem = tried && !check.ok ? check.problem : null;
  const error = (text: string) => (
    <p role="alert" className="mt-2 text-[13.5px] font-medium text-danger">
      {text}
    </p>
  );
  const submit = () => {
    setTried(true);
    if (!check.ok) return;
    const { request } = check;
    onDone();
    const id = `return:${order.number}`;
    notify({ id, tone: "good", title: t("returns.requested"), body: t("returns.requestedBody", { shop: order.shop.name }) });
    send(
      (before) => ({
        ...before,
        canReturn: false,
        return: { id: "pending", status: "requested", ...request, shopNote: null, adminNote: null, requestedAt: new Date().toISOString(), answeredAt: null, disputedAt: null, resolvedAt: null, refundedAt: null },
      }),
      { path: "return", method: "POST", json: request },
      (err) => notify({ id, tone: "bad", title: t("returns.failedTitle"), body: err instanceof ApiError && err.status === 409 ? t("returns.closed") : t("returns.failed") }),
    );
  };
  const legend = "mt-6 mb-2 text-[15px] font-semibold text-heading";
  const choice = (on: boolean) => `flex cursor-pointer items-center gap-3 rounded-xl border-[1.5px] px-4 py-3 text-[15px] ${on ? "border-mark bg-highlight font-medium text-heading" : "border-line bg-surface text-foreground hover:border-mark"}`;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}>
      <p className="text-[14px] leading-relaxed text-foreground-muted">{t("returns.sheetHint")}</p>
      <fieldset>
        <legend className={legend}>{t("returns.itemsLabel")}</legend>
        <ul className="space-y-2">
          {order.items.map((item) => {
            const count = counts[item.id]!;
            const set = (value: number) => setCounts((all) => ({ ...all, [item.id]: value }));
            return (
              <li key={item.id}>
                <label className={choice(count > 0)}>
                  <input type="checkbox" checked={count > 0} onChange={(event) => set(event.target.checked ? item.quantity : 0)} className="size-[18px] shrink-0 accent-[var(--brand)]" />
                  <Thumb path={item.imagePath} icon={item.icon} size={44} />
                  <span className="min-w-0 flex-1">
                    <bdi className="block truncate">{item.name}</bdi>
                    <span className="text-[13px] font-normal text-foreground-muted">
                      <bdi>{item.variant}</bdi> · {t("orders.quantity", { count: item.quantity })}
                    </span>
                  </span>
                </label>
                {count > 0 && item.quantity > 1 && (
                  <div className="mt-2 flex items-center justify-end gap-3 text-[14px] text-foreground-muted">
                    {t("returns.quantityOf", { count, total: item.quantity })}
                    <Quantity value={count} max={item.quantity} name={item.name} onChange={set} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {problem === "items" && error(t("returns.itemsMissing"))}
      </fieldset>
      <fieldset>
        <legend className={legend}>{t("returns.reasonLabel")}</legend>
        <div className="space-y-2">
          {RETURN_REASONS.map((option) => (
            <label key={option} className={choice(reason === option)}>
              <input type="radio" name="reason" checked={reason === option} onChange={() => setReason(option)} className="size-[18px] shrink-0 accent-[var(--brand)]" />
              {t(`returns.reason.${option}`)}
            </label>
          ))}
        </div>
        {problem === "reason" && error(t("returns.reasonMissing"))}
      </fieldset>
      <label className="block">
        <span className={`${legend} block`}>{t(reason === "other" ? "returns.detailsOtherLabel" : "returns.detailsLabel")}</span>
        <textarea value={details} onChange={(event) => setDetails(event.target.value)} maxLength={RETURN_DETAILS_MAX} rows={4} dir="auto" placeholder={t("returns.detailsPlaceholder")} className={`${FIELD} h-auto py-3 rtl:placeholder:text-right`} />
      </label>
      {problem === "details" && error(t("returns.detailsMissing"))}
      <button type="submit" className={`${PRIMARY} mt-6 w-full`}>
        {t("returns.send")}
      </button>
    </form>
  );
}
