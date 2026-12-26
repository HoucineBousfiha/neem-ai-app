import { createHash } from "node:crypto";

import { readTopic, type WatchKey } from "../../src/shared/live/protocol.ts";

// Who hears what (PLAN.md 7.10). Private rooms come only from the database, for an account whose
// sign-in was checked; public ones from what a client asks to follow.

export type Places = { shopId: string | null; admin: boolean };

export const privateRooms = (userId: string, { shopId, admin }: Places) => [`user:${userId}`, ...(shopId ? [`shop:${shopId}`] : []), ...(admin ? ["admin"] : [])];

/** A guest proves an order is theirs with its token; the room is named by what the database keeps of it: hashOrderToken, SHA-256 of "order:<token>". */
export const watchRoom = (key: WatchKey) => (key.startsWith("order:") ? `order:${createHash("sha256").update(key).digest("hex")}` : key);

/** The account whose places (its shop, the dashboard) may have changed with this topic. */
export function placesChangedFor(topic: string): string | null {
  const read = readTopic(topic);
  return read?.change.scope === "me" && (read.change.what === "shop" || read.change.what === "admin") ? read.room.slice("user:".length) : null;
}
