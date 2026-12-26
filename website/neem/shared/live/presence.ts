// Copied from src/shared/live/presence.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
import { type ChatNews, type ChatSideName, TYPING_LASTS_MS } from "./protocol.ts";

// Who is there and who is typing in the chats on screen (PLAN.md 7.12), the same for the app and the
// website. Only what the live server says now: once the connection is cut, nobody is known to be there.

export type Presence = { online: ReadonlySet<string>; typing: ReadonlySet<string> };
export const NOBODY: Presence = { online: new Set(), typing: new Set() };
export const chatRef = (side: ChatSideName, key: string) => `${side}|${key}`;

const turned = (set: ReadonlySet<string>, ref: string, on: boolean): ReadonlySet<string> => {
  if (set.has(ref) === on) return set;
  const next = new Set(set);
  if (on) next.add(ref);
  else next.delete(ref);
  return next;
};

export function createPresence() {
  let now: Presence = NOBODY;
  const listeners = new Set<() => void>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const set = (next: Presence) => {
    if (next.online === now.online && next.typing === now.typing) return;
    now = next;
    for (const listener of listeners) listener();
  };
  const type = (ref: string, on: boolean) => {
    clearTimeout(timers.get(ref));
    timers.delete(ref);
    // The last word may never come (a cut): it is over by itself.
    if (on) timers.set(ref, setTimeout(() => type(ref, false), TYPING_LASTS_MS));
    set({ ...now, typing: turned(now.typing, ref, on) });
  };
  return {
    /** `null`: the connection was cut. */
    hear(news: ChatNews | null) {
      if (news === null) {
        for (const timer of timers.values()) clearTimeout(timer);
        timers.clear();
        return set(NOBODY);
      }
      const ref = chatRef(news.side, news.key);
      if (news.typing !== undefined) type(ref, news.typing);
      if (news.online === undefined) return;
      if (!news.online) type(ref, false);
      set({ ...now, online: turned(now.online, ref, news.online) });
    },
    get: () => now,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
