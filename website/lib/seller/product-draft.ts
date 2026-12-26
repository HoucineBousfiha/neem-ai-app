"use client";

// The AI Product Studio in the browser (PLAN.md 7.6), as in the app (src/lib/marketplace/product-draft.ts):
// a new product's photos are read in the background while the seller goes on.

import { useCallback, useRef, useState } from "react";

import { useSeller, useShopData } from "@/components/seller/seller-context";
import type { ProductDraft } from "@/neem/shared/marketplace/product-draft";

import { ApiError, type CatalogMatches, postInit } from "./api";
import { type Photo, uploadOnce } from "./photos";

/** `POST my-shop/products/draft`. */
export type ProductDraftResponse = { draft: ProductDraft; matches: CatalogMatches["products"] };

export type PhotoReading = { status: "idle" | "reading" | "by_hand" } | { status: "done"; answer: ProductDraftResponse } | { status: "failed"; reason: "limit" | "offline" | "failed" };

const READING_TIMEOUT_MS = 90_000;
const setOf = (photos: Photo[]) => photos.map((photo) => photo.id).sort().join("\n");

/** `read` starts once per set of photos (again after a failure); `byHand` stops waiting. A late answer is dropped. */
export function usePhotoReading(onDraft: (answer: ProductDraftResponse, photos: Photo[]) => void) {
  const { api } = useShopData();
  const { locale } = useSeller();
  const [reading, setReading] = useState<PhotoReading>({ status: "idle" });
  const last = useRef({ set: "", run: 0, failed: false });

  const read = async (photos: Photo[]) => {
    const set = setOf(photos);
    if (last.current.set === set && !last.current.failed) return;
    const run = last.current.run + 1;
    last.current = { set, run, failed: false };
    setReading({ status: "reading" });
    try {
      const ids = await Promise.all(photos.map((photo) => uploadOnce(api, photo)));
      const answer = await api<ProductDraftResponse>("my-shop/products/draft", { ...postInit({ photos: ids, locale }), signal: AbortSignal.timeout(READING_TIMEOUT_MS) });
      if (last.current.run !== run) return;
      if (answer.draft.status === "read") onDraft(answer, photos);
      setReading({ status: "done", answer });
    } catch (err) {
      if (last.current.run !== run) return;
      last.current.failed = true;
      setReading({ status: "failed", reason: !(err instanceof ApiError) ? "offline" : err.code === "read_limit" ? "limit" : "failed" });
    }
  };

  const byHand = useCallback(() => {
    last.current.run += 1;
    setReading({ status: "by_hand" });
  }, []);

  return { reading, read, byHand };
}
