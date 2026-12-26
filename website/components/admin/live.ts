"use client";

import { useEffect, useRef } from "react";

import { useLive } from "@/lib/live";

import { refreshAdminData } from "./data";

/** The sections each change is about, by their address in the API. */
const ABOUT: Record<string, string[]> = {
  orders: ["admin/orders", "admin/returns"],
  products: ["admin/catalog", "admin/products", "admin/offers", "admin/brands", "admin/categories"],
  shops: ["admin/shops", "admin/verifications"],
  reviews: ["admin/reviews"],
  users: ["admin/users"],
  reports: ["admin/scan-reports", "admin/corrections"],
  phones: ["admin/phones"],
  settings: ["admin/brands", "admin/categories", "admin/cities"],
  activity: ["admin/activity"],
};
/** A busy minute reads each list at most this often. */
const EVERY_MS = 1500;

/** The dashboard follows what happens on the marketplace: the open section now, the others when they open. */
export function useLiveAdmin(on: boolean) {
  const waiting = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useLive((change) => {
    if (!on || (change !== null && change.scope !== "admin")) return;
    for (const prefix of change === null ? [""] : [...(ABOUT[change.what] ?? []), "admin/overview"]) waiting.current.add(prefix);
    timer.current ??= setTimeout(() => {
      timer.current = undefined;
      const prefixes = waiting.current.has("") ? [""] : [...waiting.current];
      waiting.current = new Set();
      for (const prefix of prefixes) refreshAdminData(prefix);
    }, EVERY_MS);
  });
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      timer.current = undefined;
    },
    [],
  );
}
