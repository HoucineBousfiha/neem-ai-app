import * as Sentry from "@sentry/react-native";
import { useCallback, useRef, useState } from "react";

import type { ProductPhoto } from "@/lib/free-simulation-draft";
import { ApiError, READING_TIMEOUT_MS, useApi } from "@/lib/api";
import { uploadListingPhoto } from "@/lib/marketplace/my-products";
import type { ProductDraftResponse } from "@/lib/server/routes/my-shop/products/draft";
import type { MarketLocale } from "@/shared/marketplace";

/** Where the reading of a new product's photos stands (the AI Product Studio, PLAN.md 7.6). */
export type PhotoReading =
  | { status: "idle" | "reading" | "by_hand" }
  | { status: "done"; answer: ProductDraftResponse }
  | { status: "failed"; reason: "limit" | "offline" | "failed" };

const setOf = (photos: ProductPhoto[]) => photos.map((photo) => photo.uri).sort().join("\n");

/**
 * Reads the photos in the background while the seller goes on (rule 6): `read` starts once per set of
 * photos (again after a failure), `byHand` stops waiting. An answer that comes after either is dropped.
 * `onDraft` gets the answer with the photos it was read from.
 */
export function usePhotoReading(locale: MarketLocale, onDraft: (answer: ProductDraftResponse, photos: ProductPhoto[]) => void) {
  const api = useApi();
  const [reading, setReading] = useState<PhotoReading>({ status: "idle" });
  const last = useRef({ set: "", run: 0, failed: false });

  const read = async (photos: ProductPhoto[]) => {
    const set = setOf(photos);
    if (last.current.set === set && !last.current.failed) return;
    const run = last.current.run + 1;
    last.current = { set, run, failed: false };
    setReading({ status: "reading" });
    try {
      const ids = await Promise.all(photos.map((photo) => uploadListingPhoto(api, photo)));
      const response = await api("/api/my-shop/products/draft", { method: "POST", json: { photos: ids, locale }, timeoutMs: READING_TIMEOUT_MS });
      const answer = (await response.json()) as ProductDraftResponse;
      if (last.current.run !== run) return;
      if (answer.draft.status === "read") onDraft(answer, photos);
      setReading({ status: "done", answer });
    } catch (err) {
      if (last.current.run !== run) return;
      last.current.failed = true;
      const limited = err instanceof ApiError && err.code === "read_limit";
      const offline = err instanceof TypeError;
      if (!limited && !offline) Sentry.captureException(err, { tags: { area: "product-draft" } });
      setReading({ status: "failed", reason: limited ? "limit" : offline ? "offline" : "failed" });
    }
  };

  const byHand = useCallback(() => {
    last.current.run += 1;
    setReading({ status: "by_hand" });
  }, []);

  return { reading, read, byHand };
}
