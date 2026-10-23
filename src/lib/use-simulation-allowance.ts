import { useEffect, useState } from "react";

import { useApi } from "@/lib/api";
import type { SimulationAllowance } from "@/lib/simulation-allowance";

type Api = ReturnType<typeof useApi>;

/** undefined: not known yet; null: no Neem Plus (nothing to count). */
type Known = SimulationAllowance | null | undefined;

// The last answer, so the menu and profile draw at once when they open again (then refresh).
let last: Known;

/**
 * Neem Plus's simulations for the next 24 hours, from the server (which enforces them), and whether
 * new simulations or product readings are paused for now (app_config).
 */
export async function fetchSimulationCheck(api: Api): Promise<{ allowance: SimulationAllowance | null; paused: boolean }> {
  const response = await api("/api/me/simulation-allowance", { headers: { "Cache-Control": "no-cache" } });
  const { allowance, paused } = (await response.json()) as { allowance: SimulationAllowance | null; paused?: boolean };
  last = allowance;
  return { allowance, paused: paused === true };
}

/** Neem Plus's simulations for the next 24 hours, from the server (which enforces them). */
export async function fetchSimulationAllowance(api: Api): Promise<SimulationAllowance | null> {
  return (await fetchSimulationCheck(api)).allowance;
}

/**
 * The allowance while `enabled` (a Neem Plus member on screen), loaded again whenever `refreshKey`
 * changes (e.g. each time the menu opens) and when a used slot frees up while the screen is open.
 * A failed load keeps what is shown.
 */
export function useSimulationAllowance(enabled: boolean, refreshKey?: unknown): Known {
  const api = useApi();
  const [allowance, setAllowance] = useState<Known>(last);
  const [freed, setFreed] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetchSimulationAllowance(api)
      .then((next) => !cancelled && setAllowance(next))
      .catch((err) => console.warn("Loading the simulation allowance failed:", err));
    return () => {
      cancelled = true;
    };
  }, [api, enabled, refreshKey, freed]);

  // When the oldest simulation frees its slot, show it without waiting for the next open.
  const nextAt = allowance?.nextAt;
  useEffect(() => {
    if (!enabled || !nextAt) return;
    const wait = new Date(nextAt).getTime() - Date.now() + 1000;
    if (wait > 24 * 60 * 60 * 1000) return;
    const timer = setTimeout(() => setFreed((n) => n + 1), Math.max(1000, wait));
    return () => clearTimeout(timer);
  }, [enabled, nextAt]);

  return enabled ? allowance : undefined;
}
