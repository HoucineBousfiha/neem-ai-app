// Server-only: import from API routes and Inngest functions, never from app screens.
//
// Runs that will never finish on their own: a simulation or personalized face left in progress
// because its Inngest run never started (the event wasn't sent after the row was written) or ended
// without its onFailure (an outage, a cancelled run). Left alone, a stuck simulation blocks every
// new one ("one at a time"), keeps the free credit reserved and leaves Preparing waiting forever.
import { and, eq, inArray, lt, sql } from "drizzle-orm";

import { db } from "@/db";
import { personalizedFaces, simulationFrames, simulations } from "@/db/schema";
import { failPersonalizedFace } from "@/lib/server/personalized-faces";
import { failSimulation } from "@/lib/server/simulations";

/**
 * No progress for this long means the run is gone. A healthy run writes far more often: its
 * longest quiet stretch is the wait for Day 0 (about 4 minutes), plus queueing and rate-limit
 * retries at busy times.
 */
export const STALLED_AFTER_MS = 15 * 60 * 1000;

const ACTIVE = ["queued", "planning", "generating"] as const;

/** The simulation's last sign of life: its own row or any of its frames. */
const lastProgress = sql<Date>`greatest(${simulations.updatedAt}, coalesce((select max(${simulationFrames.updatedAt}) from ${simulationFrames} where ${simulationFrames.simulationId} = ${simulations.id}), ${simulations.updatedAt}))`;

const stalledSince = () => new Date(Date.now() - STALLED_AFTER_MS);

/** Simulations in progress with no progress since STALLED_AFTER_MS. */
export async function findStalledSimulations(limit = 100) {
  return db
    .select({ id: simulations.id, userId: simulations.userId, status: simulations.status })
    .from(simulations)
    .where(and(inArray(simulations.status, [...ACTIVE]), lt(lastProgress, stalledSince())))
    .limit(limit);
}

/**
 * Ends a stalled simulation as failed, keeping its finished frames (Retry then makes only the
 * missing ones, and a failed free simulation gives its credit back). Checked again first, so a run
 * that moved since it was found is left alone. True when it was ended.
 */
export async function endStalledSimulation(simulationId: string) {
  const [still] = await db
    .select({ id: simulations.id })
    .from(simulations)
    .where(and(eq(simulations.id, simulationId), inArray(simulations.status, [...ACTIVE]), lt(lastProgress, stalledSince())));
  if (!still) return false;
  await failSimulation(simulationId, "stalled");
  return true;
}

/**
 * Personalized faces still pending with no progress since STALLED_AFTER_MS, ended as failed: the
 * profile screen stops waiting and Day 0 uses the face photo itself (as after any failed edit).
 */
export async function endStalledFaces(limit = 100) {
  const rows = await db
    .select({ id: personalizedFaces.id })
    .from(personalizedFaces)
    .where(and(eq(personalizedFaces.status, "pending"), lt(personalizedFaces.updatedAt, stalledSince())))
    .limit(limit);
  for (const row of rows) await failPersonalizedFace(row.id, "stalled");
  return rows.length;
}
