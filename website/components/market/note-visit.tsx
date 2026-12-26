"use client";

import type { HistoryKind } from "@neem/lib/server/marketplace/visits";
import { useAuth } from "@clerk/nextjs";
import { useEffect } from "react";

import { noteVisit, sendVisits } from "@/lib/market/history-store";

/** Keeps the product or shop being opened in the browsing history. */
export function NoteVisit({ kind, slug }: { kind: HistoryKind; slug: string }) {
  const { isSignedIn, userId, getToken } = useAuth();
  useEffect(() => noteVisit(kind, slug), [kind, slug]);
  // The account's other devices show it too.
  useEffect(() => {
    if (!isSignedIn || !userId) return;
    const timer = setTimeout(() => void sendVisits(userId, getToken), 1200);
    return () => clearTimeout(timer);
  }, [kind, slug, isSignedIn, userId, getToken]);
  return null;
}
