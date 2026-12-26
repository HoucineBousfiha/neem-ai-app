"use client";

import { useSyncExternalStore } from "react";

import { onStored, readStored, writeStored } from "./storage";

// Reviews this person reported (PLAN.md 7.11): kept in this browser, where they stay folded.

const KEY = "reportedReviews";
const KEPT = 200;
const listeners = new Set<() => void>();
const reported = () => readStored<string[]>(KEY) ?? [];
const tell = () => listeners.forEach((listener) => listener());

export function noteReportedReview(id: string) {
  writeStored(KEY, [id, ...reported().filter((other) => other !== id)].slice(0, KEPT));
  tell();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  const stop = onStored(KEY, listener);
  return () => {
    listeners.delete(listener);
    stop();
  };
};

export const useReportedReview = (id: string) => useSyncExternalStore(subscribe, () => reported().includes(id), () => false);
