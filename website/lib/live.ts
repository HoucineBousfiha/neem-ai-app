"use client";

import { useAuth } from "@clerk/nextjs";
import type { LiveClient } from "@neem/shared/live/client";
import { createPresence, NOBODY } from "@neem/shared/live/presence";
import type { ChatSideName, LiveChange, WatchKey } from "@neem/shared/live/protocol";
import { useEffect, useRef, useSyncExternalStore } from "react";

// The website's side of the live system (PLAN.md 7.10): what changed on the phone, in a shop or at
// Neem, told as it happens. `null` means "anything may have": read everything shown again. Without
// the live server, that is what coming back to the tab says.

const URL = process.env.NEXT_PUBLIC_REALTIME_URL;
/** A tab hidden this long lets its connection go. */
const REST_MS = 60_000;
/** Back in view, and still no word from the live server: the page reads again by itself. */
const PATIENCE_MS = 4000;

type Listener = (change: LiveChange | null) => void;
const listeners = new Set<Listener>();
let lastCut = 0;
const tell = (change: LiveChange | null) => {
  if (change === null) lastCut = Date.now();
  for (const listener of [...listeners]) listener(change);
};

/** Who is there and who types in the chats on screen (PLAN.md 7.12). */
const presence = createPresence();

// Loaded once the page is up, so it never slows down the first view.
let client: Promise<LiveClient | null> | null = null;
const live = () =>
  (client ??= URL
    ? import("@neem/shared/live/client").then(
        ({ createLiveClient }) => {
          const made = createLiveClient(URL);
          made.listen(tell);
          made.listenChats(presence.hear);
          return made;
        },
        () => {
          client = null;
          return null;
        },
      )
    : Promise.resolve(null));

/** Keeps the page connected while it is looked at, as whoever is signed in (once per area). */
export function useLiveConnection() {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const who = isSignedIn ? userId : null;

  useEffect(() => {
    if (isLoaded) void live().then((it) => it?.signedIn(who ?? null, getToken));
  }, [isLoaded, who, getToken]);

  useEffect(() => {
    if (!isLoaded) return;
    let gone = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let hiddenAt = 0;
    const start = () => void live().then((it) => !gone && document.visibilityState === "visible" && it?.start());
    const stop = () => void live().then((it) => it?.stop());
    const look = () => {
      clearTimeout(timer);
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        timer = setTimeout(stop, REST_MS);
        return;
      }
      start();
      const backAt = Date.now();
      if (URL && backAt - hiddenAt < REST_MS) return;
      timer = setTimeout(() => lastCut < backAt && tell(null), URL ? PATIENCE_MS : 0);
    };
    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", look);
    return () => {
      gone = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", look);
      stop();
    };
  }, [isLoaded]);
}

/** Runs on every change told to this page, with the listener of the latest render. */
export function useLive(listener: Listener) {
  const latest = useRef(listener);
  useEffect(() => {
    latest.current = listener;
  });
  useEffect(() => {
    const heard: Listener = (change) => latest.current(change);
    listeners.add(heard);
    return () => {
      listeners.delete(heard);
    };
  }, []);
}

/** Follows products, shops or a guest's orders while the component shows. */
export function useWatch(keys: readonly WatchKey[]) {
  const wanted = keys.join(" ");
  useEffect(() => {
    if (!wanted) return;
    let gone = false;
    let stop: (() => void) | undefined;
    void live().then((it) => {
      if (!gone) stop = it?.watch(wanted.split(" ") as WatchKey[]);
    });
    return () => {
      gone = true;
      stop?.();
    };
  }, [wanted]);
}

/** Shows these chats to the live server while the component is on screen: it says who is there, and who types in the open one. */
export function useChatsShown(side: ChatSideName, keys: readonly string[], open: string | null = null) {
  const wanted = keys.join(" ");
  useEffect(() => {
    if (!wanted && !open) return;
    let gone = false;
    let stop: (() => void) | undefined;
    void live().then((it) => {
      if (!gone) stop = it?.showChats({ side, keys: wanted ? wanted.split(" ") : [], open });
    });
    return () => {
      gone = true;
      stop?.();
    };
  }, [side, wanted, open]);
}
export const usePresence = () => useSyncExternalStore(presence.subscribe, presence.get, () => NOBODY);
/** I am writing in the open chat, or no longer. */
export const tellTyping = (on: boolean) => void live().then((it) => it?.typing(on));
