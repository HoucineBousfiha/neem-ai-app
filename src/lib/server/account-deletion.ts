// Server-only: import from API routes and Inngest functions, never from app screens.
import { eq, inArray, like } from "drizzle-orm";

import { db } from "@/db";
import {
  aiReads,
  assistantActions,
  assistantConversations,
  assistantMessages,
  entitlements,
  notifications,
  personalizedFaces,
  productScans,
  pushDevices,
  referenceInventories,
  reminderDeliveries,
  routineCompletions,
  routines,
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
  const ownRoutines = db.select({ id: routines.id }).from(routines).where(eq(routines.userId, userId));
  await db.batch([
    // The assistant's conversations, messages and action records.
    db.delete(notifications).where(eq(notifications.userId, userId)),
    db.delete(assistantActions).where(eq(assistantActions.userId, userId)),
    db.delete(assistantMessages).where(eq(assistantMessages.userId, userId)),
    db.delete(assistantConversations).where(eq(assistantConversations.userId, userId)),
    db.delete(reminderDeliveries).where(inArray(reminderDeliveries.routineId, ownRoutines)),
    db.delete(routineCompletions).where(eq(routineCompletions.userId, userId)),
    db.delete(routines).where(eq(routines.userId, userId)),
    db.delete(pushDevices).where(eq(pushDevices.userId, userId)),
    db.delete(simulations).where(eq(simulations.userId, userId)),
    db.delete(personalizedFaces).where(eq(personalizedFaces.userId, userId)),
    db.delete(productScans).where(eq(productScans.userId, userId)),
    db.delete(skinProfiles).where(eq(skinProfiles.userId, userId)),
    db.delete(entitlements).where(eq(entitlements.userId, userId)),
    db.delete(aiReads).where(eq(aiReads.userId, userId)),
    db.delete(referenceInventories).where(userInventories(userId)),
    db.delete(users).where(eq(users.id, userId)),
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
