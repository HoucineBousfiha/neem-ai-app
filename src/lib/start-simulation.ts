import { router } from "expo-router";
import { useCallback } from "react";

import { useRequireAccount } from "@/lib/require-account";

/**
 * Starts a simulation of a product the user scans: the free simulation's guided flow while the
 * account still has its free credit, else the camera (which checks the credits and the Neem Plus
 * allowance itself). A guest signs in first and lands in the right one (PLAN.md 7.2).
 */
export function useStartSimulation() {
  const requireAccount = useRequireAccount();
  return useCallback(
    () => requireAccount((account) => router.push(account.freeSimulation ? "/free-simulation" : "/scan-product")),
    [requireAccount],
  );
}
