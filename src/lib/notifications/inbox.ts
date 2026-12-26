import * as Notifications from "expo-notifications";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";

import { useApi } from "@/lib/api";
import { aboutMe, useLive } from "@/lib/live";
import { sameData } from "@/lib/same-data";
import type { InboxNotificationDto } from "@/lib/server/notifications";

export type { InboxNotificationDto };

type Inbox = { status: "loading" | "ready" | "error"; notifications: InboxNotificationDto[]; unread: number };

// One inbox for the whole app: the menu's badge and the Notifications screen read the same copy.
let inbox: Inbox = { status: "loading", notifications: [], unread: 0 };
const listeners = new Set<() => void>();
const setInbox = (next: Inbox) => {
  inbox = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

// A push can arrive a moment before its inbox entry is written: look again shortly after.
const AFTER_PUSH_MS = 1500;

/**
 * The notification inbox (routine reminders, "your simulation is ready"), with the unread count.
 * Changes show at once and are sent in the background; a failed one reloads the inbox.
 */
export function useInbox() {
  const api = useApi();
  const state = useSyncExternalStore(subscribe, () => inbox);
  const reload = useInboxReload();

  const send = useCallback(
    (request: Promise<unknown>) =>
      request.catch((err) => {
        console.warn("Updating notifications failed:", err);
        void reload();
      }),
    [reload],
  );

  const markRead = useCallback(
    (id: string) => {
      const target = inbox.notifications.find((n) => n.id === id);
      if (!target || target.read) return;
      setInbox({
        ...inbox,
        notifications: inbox.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
        unread: Math.max(0, inbox.unread - 1),
      });
      void send(api(`/api/notifications/${id}`, { method: "PATCH", json: { read: true } }));
    },
    [api, send],
  );

  const remove = useCallback(
    (id: string) => {
      const target = inbox.notifications.find((n) => n.id === id);
      if (!target) return;
      setInbox({
        ...inbox,
        notifications: inbox.notifications.filter((n) => n.id !== id),
        unread: target.read ? inbox.unread : Math.max(0, inbox.unread - 1),
      });
      void send(api(`/api/notifications/${id}`, { method: "DELETE" }));
    },
    [api, send],
  );

  const readAll = useCallback(() => {
    setInbox({ ...inbox, notifications: inbox.notifications.map((n) => ({ ...n, read: true })), unread: 0 });
    void send(api("/api/notifications", { method: "PATCH", json: { read: true } }));
  }, [api, send]);

  const clearAll = useCallback(() => {
    setInbox({ status: "ready", notifications: [], unread: 0 });
    void send(api("/api/notifications", { method: "DELETE" }));
  }, [api, send]);

  return { ...state, reload, markRead, remove, readAll, clearAll };
}

/** Reads the inbox from the server, without subscribing the caller to it. */
function useInboxReload() {
  const api = useApi();
  return useCallback(async () => {
    try {
      const response = await api("/api/notifications", { headers: { "Cache-Control": "no-cache" } });
      const body = (await response.json()) as { notifications: InboxNotificationDto[]; unread: number };
      // Nothing new: keep the same copy, so its readers don't render again.
      if (inbox.status === "ready" && sameData({ notifications: inbox.notifications, unread: inbox.unread }, body)) return;
      setInbox({ status: "ready", ...body });
    } catch (err) {
      console.warn("Loading notifications failed:", err);
      if (inbox.status !== "ready") setInbox({ ...inbox, status: "error" });
    }
  }, [api]);
}

/**
 * Keeps the inbox's count fresh while the app is open: now, each time the app comes back to the
 * foreground, and when a notification arrives. Mounted once, with the side menu. It only reloads:
 * the layout it sits in (around every tab) doesn't render again when the inbox changes.
 */
export function useInboxRefresh() {
  const reload = useInboxReload();
  // Read or cleared on the website, or a new one.
  useLive((change) => {
    if (aboutMe(change, "inbox")) void reload();
  });
  useEffect(() => {
    void reload();
    const appState = AppState.addEventListener("change", (next) => next === "active" && void reload());
    let timer: ReturnType<typeof setTimeout> | null = null;
    const received =
      Platform.OS === "web"
        ? null
        : Notifications.addNotificationReceivedListener(() => {
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => void reload(), AFTER_PUSH_MS);
          });
    return () => {
      appState.remove();
      received?.remove();
      if (timer) clearTimeout(timer);
    };
  }, [reload]);
}
