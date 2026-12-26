import { useAuth } from "@clerk/expo";
import Constants from "expo-constants";
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { AppState } from "react-native";

import { createLiveClient } from "@/shared/live/client";
import { createPresence } from "@/shared/live/presence";
import type { ChatSideName, LiveChange, WatchKey } from "@/shared/live/protocol";

// The app's side of the live system (PLAN.md 7.10): what changed on the website, in a shop or at
// Neem, told as it happens. `null` means "anything may have": read what is shown again. Each store
// listens for what it keeps; nothing depends on it (pages still read when they open).

/** On this computer: the phone reaches the live server where it reaches the dev server. */
function address() {
  const url = process.env.EXPO_PUBLIC_REALTIME_URL;
  const host = __DEV__ ? Constants.expoConfig?.hostUri?.split(":")[0] : undefined;
  return host ? url?.replace("//localhost", `//${host}`) : url;
}

/** Back in the app, and still no word from the live server: what is shown is read again anyway. */
const PATIENCE_MS = 4000;

type Listener = (change: LiveChange | null) => void;
const listeners = new Set<Listener>();
let lastCut = 0;
const tell: Listener = (change) => {
  if (change === null) lastCut = Date.now();
  for (const listener of [...listeners]) listener(change);
};
const url = address();
const client = url ? createLiveClient(url) : null;
client?.listen(tell);
const presence = createPresence();
client?.listenChats(presence.hear);

/** Connected while the app is in front, as whoever is signed in (mounted once, in the root layout). */
export function useLiveConnection() {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const who = isSignedIn && userId ? userId : null;
  // Clerk's getToken can be a new function on any render.
  const token = useRef(getToken);
  useLayoutEffect(() => {
    token.current = getToken;
  });

  useEffect(() => {
    if (isLoaded) client?.signedIn(who, () => token.current());
  }, [isLoaded, who]);

  useEffect(() => {
    if (!isLoaded) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let away = false;
    if (AppState.currentState !== "background") client?.start();
    const states = AppState.addEventListener("change", (state) => {
      clearTimeout(timer);
      if (state === "background") {
        away = true;
        client?.stop();
      } else if (state === "active" && away) {
        away = false;
        const backAt = Date.now();
        client?.start();
        timer = setTimeout(() => lastCut < backAt && tell(null), client ? PATIENCE_MS : 0);
      }
    });
    return () => {
      clearTimeout(timer);
      states.remove();
      client?.stop();
    };
  }, [isLoaded]);
}

/** Runs on every change told to the app, with the listener of the latest render. */
export function useLive(listener: Listener) {
  const latest = useRef(listener);
  useLayoutEffect(() => {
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

/** Something changed for the account ("cart", "orders"…), or anything may have. */
export const aboutMe = (change: LiveChange | null, ...whats: string[]) => change === null || (change.scope === "me" && whats.includes(change.what));
/** The same, for the shop the account runs. */
export const aboutShop = (change: LiveChange | null, ...whats: string[]) => change === null || (change.scope === "shop" && whats.includes(change.what));

/** Follows products, shops or a guest's orders while the component is mounted. */
export function useWatch(keys: readonly WatchKey[]) {
  const wanted = keys.join(" ");
  useEffect(() => {
    if (wanted) return client?.watch(wanted.split(" ") as WatchKey[]);
  }, [wanted]);
}

/** Shows these chats to the live server while the component is mounted: it says who is there, and who types in the open one. */
export function useChatsShown(side: ChatSideName, keys: readonly string[], open: string | null = null) {
  const wanted = keys.join(" ");
  useEffect(() => {
    if (wanted || open) return client?.showChats({ side, keys: wanted ? wanted.split(" ") : [], open });
  }, [side, wanted, open]);
}
export const usePresence = () => useSyncExternalStore(presence.subscribe, presence.get);
/** I am writing in the open chat, or no longer. */
export const tellTyping = (on: boolean) => client?.typing(on);
