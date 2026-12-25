"use client";

import type { OrderStatus, ReturnStatus } from "@neem/marketplace";

import { useMarket } from "./context";

export const isClosed = (status: OrderStatus) => status === "cancelled" || status === "rejected" || status === "returned";

const PILL = "inline-flex rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold";

export function StatusPill({ status }: { status: OrderStatus }) {
  const { t } = useMarket();
  return <span className={`${PILL} ${isClosed(status) ? "bg-surface-muted text-foreground-muted" : "bg-highlight text-heading"}`}>{t(`orders.status.${status}`)}</span>;
}

export function ReturnPill({ status }: { status: ReturnStatus }) {
  const { t } = useMarket();
  return <span className={`${PILL} ${status === "refused" ? "bg-danger/10 text-danger" : "bg-highlight text-heading"}`}>{t(`returns.status.${status}`)}</span>;
}
