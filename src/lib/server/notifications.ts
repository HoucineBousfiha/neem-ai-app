// Server-only: import from API routes and Inngest functions, never from app screens.
import { and, count, desc, eq, isNull } from "drizzle-orm";

import { db } from "@/db";
import { type InboxNotificationData, notifications } from "@/db/schema";
import { isUuid } from "@/lib/routine-schedule";

/** How many notifications the inbox keeps showing (older ones stay until cleared, unseen). */
const SHOWN = 100;

export type InboxNotificationDto = {
  id: string;
  data: InboxNotificationData;
  read: boolean;
  createdAt: string;
};

/**
 * Puts a sent notification in the user's inbox. The same `key` (a reminder reaching several
 * devices, a retried send) is kept once.
 */
export async function recordNotification(userId: string, key: string, data: InboxNotificationData) {
  await db.insert(notifications).values({ userId, key, data }).onConflictDoNothing();
}

/** The inbox, newest first, with how many are unread. */
export async function listNotifications(userId: string) {
  const [rows, [unread]] = await Promise.all([
    db.select().from(notifications).where(eq(notifications.userId, userId)).orderBy(desc(notifications.createdAt)).limit(SHOWN),
    db.select({ n: count() }).from(notifications).where(and(eq(notifications.userId, userId), isNull(notifications.readAt))),
  ]);
  return {
    notifications: rows.map((r): InboxNotificationDto => ({ id: r.id, data: r.data, read: r.readAt !== null, createdAt: r.createdAt.toISOString() })),
    unread: unread?.n ?? 0,
  };
}

/** Marks one notification (or, without an id, all of them) read. Safe to repeat. */
export async function markNotificationsRead(userId: string, id?: string) {
  if (id !== undefined && !isUuid(id)) return;
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt), ...(id ? [eq(notifications.id, id)] : [])));
}

/** Deletes one notification (or, without an id, the whole inbox). Safe to repeat. */
export async function deleteNotifications(userId: string, id?: string) {
  if (id !== undefined && !isUuid(id)) return;
  await db.delete(notifications).where(and(eq(notifications.userId, userId), ...(id ? [eq(notifications.id, id)] : [])));
}
