import { useCallback, useEffect, useState } from "react";

import type { FaceModelsResponse } from "@/lib/server/routes/face-models";
import { STEP_PADDING_X } from "@/components/free-simulation/step-header";
import { useApi } from "@/lib/api";
import { prefetchImages, remoteImages } from "@/lib/remote-images";

export type FaceModelItem = FaceModelsResponse["models"][number];

type Api = ReturnType<typeof useApi>;
type State = { status: "loading" } | { status: "ready"; models: FaceModelItem[] } | { status: "error" };
type Result = { attempt: number } & ({ status: "ready"; models: FaceModelItem[] } | { status: "error" });

// The catalogue rarely changes: later steps reuse the list from step 1 and render the face at once.
let cached: FaceModelItem[] | null = null;
// One request at a time: the preload at sign-in and the screen share it.
let inflight: Promise<FaceModelItem[]> | null = null;

function fetchFaceModels(api: Api) {
  inflight ??= api("/api/face-models")
    .then((response) => response.json() as Promise<FaceModelsResponse>)
    .then(({ models }) => (cached = models))
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

// Grid layout of the choose-model screen (face-model-picker): three tiles across.
export const FACE_GRID_GAP_X = 10;

/** Width of one face tile in a grid `width` wide: the size (and so the URL) tiles and the preload share. */
export const faceCardWidth = (width: number) => Math.floor((width - FACE_GRID_GAP_X * 2) / 3);

/**
 * Loads the catalogue and downloads every tile into the image cache, so the choose-model screen
 * draws its faces on the first frame. Started at sign-in, while the account is still loading.
 */
export async function preloadFaceModels(api: Api, viewportWidth: number) {
  try {
    const models = cached ?? (await fetchFaceModels(api));
    // The choose-model screen's grid spans the screen inside the step padding.
    const width = faceCardWidth(viewportWidth - STEP_PADDING_X * 2);
    // Women first: the tab the screen opens on.
    const ordered = [...models].sort((a, b) => Number(a.gender !== "female") - Number(b.gender !== "female"));
    await prefetchImages(ordered.map((m) => remoteImages.faceModel(m.imagePath, width)), 15000);
  } catch (err) {
    console.warn("Preloading face models failed:", err);
  }
}

/** Active face models from the server, in display order. */
export function useFaceModels() {
  const api = useApi();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(() => (cached ? { attempt: 0, status: "ready", models: cached } : null));

  useEffect(() => {
    if (attempt === 0 && cached) return;
    let cancelled = false;
    fetchFaceModels(api)
      .then((models) => {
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

// ---- Saving the choice ---------------------------------------------------------------------------

// The face picked last, while (or after) it is sent to the server.
let pendingSave: { faceModelId: string; promise: Promise<void> } | null = null;

/** Stores the chosen face on the account. The screen moves on at once; this runs behind it. */
export function saveFaceModel(api: Api, faceModelId: string) {
  const promise = api("/api/me/face-model", { method: "PUT", json: { faceModelId } }).then(() => undefined);
  pendingSave = { faceModelId, promise };
  promise.catch((err) => console.warn("Saving the face model failed (retried before it's needed):", err));
  return promise;
}

/**
 * Resolves once the chosen face is on the server: steps that build on it (the skin profile, the
 * simulation) wait here. A save that failed in the background is sent once more; if that fails
 * too, it throws and the step shows its usual error.
 */
export async function faceModelSaved(api: Api) {
  const pending = pendingSave;
  if (!pending) return;
  try {
    await pending.promise;
  } catch {
    if (pendingSave === pending) await saveFaceModel(api, pending.faceModelId);
  }
}
