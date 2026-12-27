import { useCallback, useState } from "react";

import i18n from "@/i18n";
import { alerts } from "@/lib/alerts";
import { useApi } from "@/lib/api";
import { refreshCatalog, useCatalog } from "@/lib/marketplace/catalog";
import type { ToTryResponse } from "@/lib/server/routes/me/to-try";

type WaitingProduct = ToTryResponse["products"][number];
export type TryProduct = Omit<WaitingProduct, "keptAt">;

// Products waiting to be seen on oneself (PLAN.md 7.15): kept on the website, or here once today's
// free simulation is used. They leave when they are simulated or removed.
const PATH = "/api/me/to-try";
const NONE: WaitingProduct[] = [];

export function useToTry(enabled: boolean) {
  const api = useApi();
  const { state, refresh } = useCatalog<ToTryResponse>(enabled ? PATH : null);
  // Removed on this screen: gone at once, before the server says so.
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const products = state.status === "ready" ? state.data.products.filter((product) => !removed.has(product.slug)) : NONE;

  const remove = useCallback(
    async (slug: string) => {
      const back = () =>
        setRemoved((current) => {
          const next = new Set(current);
          next.delete(slug);
          return next;
        });
      setRemoved((current) => new Set(current).add(slug));
      try {
        await api(`/api/me/to-try/${slug}`, { method: "DELETE" });
        await refreshCatalog(api, [PATH]);
      } catch {
        alerts.error({ id: `try:${slug}`, title: i18n.t("seeOnMe.removeFailed"), message: i18n.t("alerts.failedBody") });
      }
      // Kept again later, it shows again.
      back();
    },
    [api],
  );
  return { products, remove, refresh };
}

/** Keeps a product for another day; says so at once, and says otherwise if it wasn't saved. */
export function useKeepToTry() {
  const api = useApi();
  return useCallback(
    (slug: string) => {
      const id = `try:${slug}`;
      const save = async () => {
        alerts.success({ id, title: i18n.t("seeOnMe.kept"), message: i18n.t("seeOnMe.keptBody") });
        try {
          await api(`/api/me/to-try/${slug}`, { method: "PUT" });
          await refreshCatalog(api, [PATH]);
        } catch {
          alerts.error({ id, title: i18n.t("seeOnMe.keepFailed"), message: i18n.t("alerts.failedBody"), action: { label: i18n.t("alerts.retry"), onPress: () => void save() } });
        }
      };
      void save();
    },
    [api],
  );
}
