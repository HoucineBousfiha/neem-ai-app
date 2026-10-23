import { useCallback } from "react";

import { useAccount } from "@/lib/account";
import { useApi } from "@/lib/api";

/**
 * The one-time "not medical advice" acknowledgement, asked before the user's first simulation
 * (free flow, Plus flow and the assistant alike) and kept on the account, so it isn't asked again
 * on another phone. `accept` shows it at once; the request runs behind it, once more if it fails.
 */
export function useMedicalDisclaimer() {
  const api = useApi();
  const { state, patch } = useAccount();
  const needed = state.status === "ready" && !state.account.disclaimerAcceptedAt;

  const accept = useCallback(() => {
    patch({ disclaimerAcceptedAt: new Date().toISOString() });
    const send = () => api("/api/me/disclaimer", { method: "POST" });
    send()
      .catch(() => new Promise((resolve) => setTimeout(resolve, 1500)).then(send))
      .catch((err) => console.warn("Recording the medical disclaimer failed:", err));
  }, [api, patch]);

  return { needed, accept };
}
