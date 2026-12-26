"use client";

import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";

import { ensureAccount } from "../account";
import { ApiError, type GetToken, marketFetch, twice } from "./api";

// What the signed-in account has at an API address ("orders", "notifications"…), read once and shared
// by every part of the page that shows it (PLAN.md 7.10). It shows what it knows at once and reads
// again behind: when a page opens, when the window comes back, and when the live server says the
// account changed on another device (`refreshResources`).

type Entry = { data?: unknown; failed?: boolean; at: number; version: number; reading?: Promise<void> };

/** An answer this recent isn't asked for again by the next page that needs it. */
const FRESH_MS = 4000;

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
const mounted = new Map<string, number>();
let owner: string | null = null;
let token: GetToken = async () => null;

const tell = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const patch = (path: string, next: Partial<Entry>) => {
  entries.set(path, { at: 0, version: 0, ...entries.get(path), ...next });
  tell();
};

/** Whose data this is. Another account, or none: what was kept goes at once. */
export function setOwner(userId: string | null, getToken: GetToken) {
  token = getToken;
  if (owner === userId) return;
  owner = userId;
  entries.clear();
  tell();
}

/** A request for the signed-in account. Its first one makes the account known to Neem. */
export async function accountFetch<T>(path: string, init?: { method?: string; json?: unknown }): Promise<T> {
  await ensureAccount(token);
  return marketFetch<T>(path, token, init);
}

function read(path: string): Promise<void> {
  const known = entries.get(path);
  if (known?.reading) return known.reading;
  const [asked, version] = [owner, known?.version ?? 0];
  const reading = twice(() => accountFetch(path))
    .then(
      (data) => {
        if (asked !== owner) return;
        const now = entries.get(path);
        // Changed here meanwhile: the answer may be from before. The change reads it again once saved.
        if ((now?.version ?? 0) !== version) return patch(path, { reading: undefined });
        const same = now?.data !== undefined && JSON.stringify(now.data) === JSON.stringify(data);
        patch(path, { data: same ? now.data : data, failed: false, at: Date.now(), reading: undefined });
      },
      () => {
        if (asked === owner) patch(path, { failed: true, reading: undefined });
      },
    );
  entries.set(path, { at: 0, version, ...known, reading });
  return reading;
}

/** Reads again everything at these addresses: now if the page shows it, else when it next does. */
export function refreshResources(...starts: string[]) {
  const wanted = [...entries.keys()].filter((path) => starts.some((start) => path === start || path.startsWith(`${start}/`) || path.startsWith(`${start}?`)));
  return Promise.all(
    wanted.map((path) => {
      if (!mounted.get(path)) return void entries.set(path, { ...entries.get(path)!, at: 0 });
      // One already on its way may have left before the change.
      const going = entries.get(path)?.reading;
      return going ? going.then(() => read(path)) : read(path);
    }),
  );
}

/** Shows a change at once (rule 6). `save` sends it; whether it lands or not, the account is read again. */
export async function changeResource<T>(path: string, change: (data: T) => T, save: () => Promise<unknown>) {
  const before = entries.get(path);
  if (before?.data !== undefined) patch(path, { data: change(before.data as T), version: before.version + 1 });
  try {
    await twice(save);
  } finally {
    void refreshResources(path.split("?")[0]!);
  }
}

export const isRefused = (err: unknown, status?: number) => err instanceof ApiError && (status === undefined || err.status === status);

export type Resource<T> = ({ status: "loading"; data?: undefined } | { status: "error"; data?: undefined } | { status: "ready"; data: T }) & { reload: () => Promise<void> };

/** The account's data at an API address; null (or nobody signed in) asks for nothing and stays loading. */
export function useResource<T>(path: string | null): Resource<T> {
  const { isSignedIn, userId, getToken } = useAuth();
  const active = isSignedIn ? path : null;
  const entry = useSyncExternalStore(
    subscribe,
    () => (active && owner === userId ? entries.get(active) : undefined),
    () => undefined,
  );

  useEffect(() => {
    if (!active || !userId) return;
    setOwner(userId, getToken);
    mounted.set(active, (mounted.get(active) ?? 0) + 1);
    const look = () => {
      if (document.visibilityState === "visible" && Date.now() - (entries.get(active)?.at ?? 0) > FRESH_MS) void read(active);
    };
    look();
    document.addEventListener("visibilitychange", look);
    return () => {
      mounted.set(active, (mounted.get(active) ?? 1) - 1);
      document.removeEventListener("visibilitychange", look);
    };
  }, [active, userId, getToken]);

  const reload = useCallback(async () => {
    if (!active) return;
    patch(active, { failed: false });
    await read(active);
  }, [active]);
  const { data, failed } = entry ?? {};
  return useMemo<Resource<T>>(() => (data !== undefined ? { status: "ready", data: data as T, reload } : { status: failed ? "error" : "loading", reload }), [data, failed, reload]);
}
