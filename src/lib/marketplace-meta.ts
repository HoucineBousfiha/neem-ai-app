import { useEffect, useState } from "react";

import type { MarketplaceMetaResponse } from "@/lib/server/routes/marketplace/meta";
import { useApi } from "@/lib/api";

export type MarketplaceMeta = MarketplaceMetaResponse;
export type MarketCategory = MarketplaceMeta["categories"][number];
export type MarketCity = MarketplaceMeta["cities"][number];

// Cities and categories change only when an admin reseeds them: read once per launch and shared by
// every screen (Home, Explore, checkout later). A failed read is tried again on the next mount.
let cached: MarketplaceMeta | null = null;
let inflight: Promise<MarketplaceMeta> | null = null;

export type MetaState = { status: "loading" } | { status: "ready"; meta: MarketplaceMeta } | { status: "error"; retry: () => void };

export function useMarketplaceMeta(): MetaState {
  const api = useApi();
  const [meta, setMeta] = useState<MarketplaceMeta | null>(cached);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (cached) return;
    let cancelled = false;
    inflight ??= api("/api/marketplace/meta").then(async (response) => (await response.json()) as MarketplaceMeta);
    inflight
      .then((next) => {
        cached = next;
        if (!cancelled) setMeta(next);
      })
      .catch((err) => {
        inflight = null;
        console.warn("Loading the marketplace's cities and categories failed:", err);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [api, attempt]);

  if (meta) return { status: "ready", meta };
  if (failed)
    return {
      status: "error",
      retry: () => {
        setFailed(false);
        setAttempt((n) => n + 1);
      },
    };
  return { status: "loading" };
}
