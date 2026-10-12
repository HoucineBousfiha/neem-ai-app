import { useCallback, useEffect, useState } from "react";

import type { FaceModelsResponse } from "@/app/api/face-models+api";
import { useApi } from "@/lib/api";

export type FaceModelItem = FaceModelsResponse["models"][number];

type State = { status: "loading" } | { status: "ready"; models: FaceModelItem[] } | { status: "error" };
type Result = { attempt: number } & ({ status: "ready"; models: FaceModelItem[] } | { status: "error" });

// The catalogue rarely changes: later steps reuse the list from step 1 and render the face at once.
let cached: FaceModelItem[] | null = null;

/** Active face models from the server, in display order. */
export function useFaceModels() {
  const api = useApi();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(() => (cached ? { attempt: 0, status: "ready", models: cached } : null));

  useEffect(() => {
    if (attempt === 0 && cached) return;
    let cancelled = false;
    api("/api/face-models")
      .then((response) => response.json() as Promise<FaceModelsResponse>)
      .then(({ models }) => {
        cached = models;
        if (!cancelled) setResult({ attempt, status: "ready", models });
      })
      .catch((err) => {
        console.warn("Face models fetch failed:", err);
        if (!cancelled) setResult({ attempt, status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [api, attempt]);

  const state: State = result?.attempt === attempt ? result : { status: "loading" };
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, reload };
}
