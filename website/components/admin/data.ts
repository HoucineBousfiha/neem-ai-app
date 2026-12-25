"use client";

import { useAuth } from "@clerk/nextjs";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";

import { adminFetch, adminPost, type GetToken } from "@/lib/admin-api";

// The dashboard's data, kept while it is open: a section shows what it had last time at once and
// reads it again quietly, so moving between sections never blanks the page. Nothing is stored on
// the computer, and it is all forgotten at sign-out.

type Entry = { data: unknown; error: boolean; loading: boolean; generation: number };
const NOTHING: Entry = { data: null, error: false, loading: false, generation: 0 };
const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const patch = (path: string, change: Partial<Entry>) => {
  entries.set(path, { ...(entries.get(path) ?? NOTHING), ...change });
  emit();
};

// The newest read of each path: an older answer arriving late is dropped.
const reads = new Map<string, number>();
let epoch = 0;

async function read(path: string, getToken: GetToken) {
  const turn = (reads.get(path) ?? 0) + 1;
  const started = epoch;
  reads.set(path, turn);
  patch(path, { loading: true });
  try {
    const data = await adminFetch<unknown>(path, getToken);
    if (reads.get(path) === turn && started === epoch) patch(path, { data, error: false, loading: false });
  } catch {
    if (reads.get(path) === turn && started === epoch) patch(path, { error: true, loading: false });
  }
}

export function useAdminData<T>(path: string | null) {
  const { getToken } = useAuth();
  const entry = useSyncExternalStore(
    subscribe,
    () => (path ? (entries.get(path) ?? NOTHING) : NOTHING),
    () => NOTHING,
  );
  useEffect(() => {
    if (path) void read(path, getToken);
  }, [path, entry.generation, getToken]);
  const reload = useCallback(() => {
    if (path) void read(path, getToken);
  }, [path, getToken]);
  return { data: entry.data as T | null, error: entry.error && entry.data === null, loading: entry.loading, reload };
}

/** Something is being read (the bar under the header). */
export const useAdminBusy = () =>
  useSyncExternalStore(
    subscribe,
    () => [...entries.values()].some((entry) => entry.loading),
    () => false,
  );

/** Reads these again: the ones on screen now, the others when they next open. "" means everything. */
export function refreshAdminData(prefix = "") {
  for (const [path, entry] of entries) if (path.startsWith(prefix)) entries.set(path, { ...entry, generation: entry.generation + 1 });
  emit();
}

/** Signed out, or another account: nothing of the last one stays. */
export function forgetAdminData() {
  if (entries.size === 0) return;
  epoch++;
  entries.clear();
  emit();
}

// How the last change went, at the bottom of the screen in every section.
export type Toast = { tone: "good" | "bad"; text: string; id: number };
let toast: Toast | null = null;
export const useToast = () =>
  useSyncExternalStore(
    subscribe,
    () => toast,
    () => null,
  );
export function say(tone: Toast["tone"], text: string) {
  toast = { tone, text, id: (toast?.id ?? 0) + 1 };
  emit();
}
export function clearToast(id: number) {
  if (toast?.id !== id) return;
  toast = null;
  emit();
}

/**
 * Sends a change. It shows at once (`change`: the list it is in, and what it becomes), then the
 * server's copy replaces it; if it doesn't save, the list goes back and the message says why.
 */
export function useAdminChange() {
  const { getToken } = useAuth();
  return useCallback(
    async <T, R = unknown>({
      path,
      body,
      change,
      done,
      failed,
      refresh = [],
    }: {
      path: string;
      body: unknown;
      change?: { path: string; to: (data: T) => T };
      done: string | ((result: R) => string);
      failed: (err: unknown) => string;
      /** Other lists this touches (path prefixes). */
      refresh?: string[];
    }) => {
      const before = change ? entries.get(change.path)?.data : null;
      const changed = change && before ? change.to(before as T) : null;
      if (change && changed) patch(change.path, { data: changed });
      if (typeof done === "string") say("good", done);
      try {
        const result = await adminPost<R>(path, getToken, body);
        if (typeof done === "function") say("good", done(result));
        if (change) refreshAdminData(change.path.split("?")[0]);
        for (const prefix of ["admin/overview", "admin/activity", ...refresh]) refreshAdminData(prefix);
        return true;
      } catch (err) {
        // Only if nothing newer arrived meanwhile.
        if (change && entries.get(change.path)?.data === changed) patch(change.path, { data: before });
        say("bad", failed(err));
        return false;
      }
    },
    [getToken],
  );
}

/**
 * What the page shows, kept in the address: the tab, the search and the open row, so Back closes a
 * panel and a link can be shared. Changing it never asks the server for the page again.
 */
export function useView() {
  const params = useSearchParams();
  const set = useCallback((next: Record<string, string | null>, { back = false }: { back?: boolean } = {}) => {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(next)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href === window.location.href) return;
    window.history[back ? "pushState" : "replaceState"](null, "", url);
  }, []);
  return useMemo(
    () => ({
      tab: params.get("tab"),
      q: params.get("q") ?? "",
      id: params.get("id"),
      get: (key: string) => params.get(key),
      set,
      open: (id: string) => set({ id }, { back: true }),
      close: () => set({ id: null }),
    }),
    [params, set],
  );
}
