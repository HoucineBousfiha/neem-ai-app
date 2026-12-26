// Server-only: import from API routes and Inngest functions, never from app screens.
import { and, eq, inArray, like, sql } from "drizzle-orm";

import { batchDb, db } from "@/db";
import {
  aiReads,
  assistantActions,
  assistantConversations,
  assistantMessages,
  contentReports,
  entitlements,
  notifications,
  personalizedFaces,
  productScanReports,
  productScans,
  pushDevices,
  referenceInventories,
  reminderDeliveries,
  routineCompletions,
  routines,
  shopMessages,
  simulations,
  skinProfiles,
  users,
} from "@/db/schema";
import { unlinkUserEvents } from "@/lib/server/events";
import { deleteFolder, userFolder } from "@/lib/server/imagekit";

// Deleting an account removes everything that belongs to the user. Only `free_credit_claims`
// stays: a hash of the email (no personal data, no link to any row), so a new account with the
// same email doesn't earn a second free credit.

/** The cached readings of the user's own photos (the personalized faces), keyed by their path. */
const userInventories = (userId: string) => like(referenceInventories.imagePath, `${userFolder(userId)}/%`);

/**
 * Every row the user owns, in one transaction: either all of it is gone or none of it is, so a
 * failed attempt never leaves half an account behind (the step is retried as a whole). Children
 * first, in foreign-key order; a simulation's frames go with it (cascade). Safe to repeat.
 */
export async function deleteUserRows(userId: string) {
  const ownRoutines = batchDb.select({ id: routines.id }).from(routines).where(eq(routines.userId, userId));
  await batchDb.batch([
    // The assistant's conversations, messages and action records.
    batchDb.delete(notifications).where(eq(notifications.userId, userId)),
    batchDb.delete(assistantActions).where(eq(assistantActions.userId, userId)),
    batchDb.delete(assistantMessages).where(eq(assistantMessages.userId, userId)),
    batchDb.delete(assistantConversations).where(eq(assistantConversations.userId, userId)),
    batchDb.delete(reminderDeliveries).where(inArray(reminderDeliveries.routineId, ownRoutines)),
    batchDb.delete(routineCompletions).where(eq(routineCompletions.userId, userId)),
    batchDb.delete(routines).where(eq(routines.userId, userId)),
    batchDb.delete(pushDevices).where(eq(pushDevices.userId, userId)),
    batchDb.delete(simulations).where(eq(simulations.userId, userId)),
    batchDb.delete(personalizedFaces).where(eq(personalizedFaces.userId, userId)),
    // Reports stay for the admin without the person or their words; their own content goes with them.
    batchDb
      .update(contentReports)
      .set({ userId: null, note: null, seen: sql`case when ${inArray(contentReports.kind, ["product", "shop", "review", "message", "chat"])} then ${contentReports.seen} else '{}'::jsonb end` })
      .where(eq(contentReports.userId, userId)),
    // A reported product stays held back until it's checked: the report loses the person and their words.
    batchDb.update(productScanReports).set({ userId: null, scanId: null, note: null }).where(eq(productScanReports.userId, userId)),
    batchDb.delete(productScans).where(eq(productScans.userId, userId)),
    batchDb.delete(skinProfiles).where(eq(skinProfiles.userId, userId)),
    batchDb.delete(entitlements).where(eq(entitlements.userId, userId)),
    batchDb.delete(aiReads).where(eq(aiReads.userId, userId)),
    batchDb.delete(referenceInventories).where(userInventories(userId)),
    // What they answered for a shop stays in its chats, without the photos and documents, which go with their folder.
    batchDb
      .update(shopMessages)
      .set({ extra: sql`${shopMessages.extra} || '{"file": null}'::jsonb` })
      .where(and(eq(shopMessages.senderId, userId), sql`${shopMessages.extra} ? 'file'`)),
    batchDb.delete(users).where(eq(users.id, userId)),
    unlinkUserEvents(userId),
  ]);
}

/**
 * The user's images in ImageKit (photos, personalized faces, generated frames), and any reading
 * of them cached after the rows were deleted (a step that was already running). Safe to repeat.
 */
export async function deleteUserImages(userId: string) {
  await deleteFolder(userFolder(userId));
  await db.delete(referenceInventories).where(userInventories(userId));
}
