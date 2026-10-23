import { useEffect } from "react";

import { useApi } from "@/lib/api";

/**
 * Records that a screen was shown, once per visit, for the funnel (`events`, POST /api/events).
 * Fire and forget: a failed request is dropped, it never shows.
 */
export function useScreenEvent(name: "paywall_viewed", props: Record<string, string> = {}) {
  const api = useApi();
  const key = JSON.stringify(props);
  useEffect(() => {
    api("/api/events", { method: "POST", json: { name, props: JSON.parse(key) } }).catch(() => {});
  }, [api, name, key]);
}
