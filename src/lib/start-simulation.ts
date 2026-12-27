import { type Href, router } from "expo-router";
import { useCallback } from "react";

import { useRequireAccount } from "@/lib/require-account";
import { flowPath } from "@/lib/simulation-flow";

/** "See it on me" for a marketplace product: the few questions about what it is for, then the simulation. */
export const simulateHref = (slug: string) => ({ pathname: flowPath("focus"), params: { listing: slug } }) as unknown as Href;

/**
 * Starts a simulation; a guest signs in first and lands in the right place (PLAN.md 7.15). With a
 * marketplace product's slug there is no photo to take; without one, the camera opens for any product.
 */
export function useStartSimulation() {
  const requireAccount = useRequireAccount();
  return useCallback((slug?: string) => requireAccount(() => router.push(slug ? simulateHref(slug) : "/scan-product")), [requireAccount]);
}
