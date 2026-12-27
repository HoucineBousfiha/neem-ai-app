import { useMemo } from "react";

import { refreshCatalog, useCatalog } from "@/lib/marketplace/catalog";
import type { ReadyProduct } from "@/lib/server/routine-products";
import type { ReadyProductsResponse } from "@/lib/server/routes/routines/ready";
import { useApi } from "@/lib/api";
import { categoryUsagePlan } from "@/lib/routine-schedule";
import type { RoutineProductInput } from "@/lib/routines";

export type { ReadyProduct };

// What can join the routine (PLAN.md 7.15): products bought on Neem and delivered, not in it yet.
const PATH = "/api/routines/ready";
const NONE: ReadyProduct[] = [];

export function useReadyForRoutine(enabled = true) {
  const { state, refresh } = useCatalog<ReadyProductsResponse>(enabled ? PATH : null);
  const products = state.status === "ready" ? state.data.products : NONE;
  return { status: state.status, products, refresh };
}

/** One just joined the routine: it stops waiting everywhere. */
export function useForgetReady() {
  const api = useApi();
  return useMemo(() => () => void refreshCatalog(api, [PATH]), [api]);
}

export const readyProductInput = (product: ReadyProduct): RoutineProductInput => ({
  name: product.name,
  brand: product.brand,
  category: product.category,
  label: categoryUsagePlan(product.category),
  imagePath: product.imagePath,
  sample: false,
});

/** Setting up a delivered product's routine. */
export const setUpHref = (product: ReadyProduct) => ({ pathname: "/routine-setup", params: { product: product.productId } }) as const;
