// Server-only: import from API routes and Inngest functions, never from app screens.
//
// The user's skin on their face model: the face photo (never modified) edited to show a skin
// profile's concerns. Made in the background as soon as a profile exists or changes, shown on the
// skin profile screen, and reused as the simulation's Day 0, so both show the same image for one
// paid edit.
import { createHash } from "node:crypto";

import { and, eq, gte, isNull, ne, sql } from "drizzle-orm";

import { db } from "@/db";
import { faceModels, personalizedFaces, skinProfiles, users, type PersonalizedFace, type SkinProfileRow } from "@/db/schema";
import type { ProfileConcern } from "@/lib/skin-profile";
import { inngest, personalizedFaceRequested } from "@/inngest/client";
import { downloadImage, publicImageUrl, signedImageUrl, signedOriginalUrl, uploadPrivateFile, userFolder } from "@/lib/server/imagekit";
import { EDIT_INPUT, editImage, IMAGE_MODEL, IMAGE_QUALITY, IMAGE_SIZE, ProviderError, structuredResponse, type Usage } from "@/lib/server/openai";
import {
  DAY_ZERO_CHECK_SCHEMA,
  dayZeroCheckInput,
  dayZeroCheckInstructions,
  type DayZeroCorrection,
  dayZeroPrompt,
  evaluateDayZero,
  parseDayZeroCheck,
} from "@/lib/server/simulation-prompts";

/** Paid edits per face: the first, plus one more when it misses the profile. */
export const PERSONALIZE_ATTEMPTS = 2;
/** Different skin states one user can have rendered per rolling day (each is a paid edit). */
const DAILY_CAP = 30;

/** Same photo and same concerns (in any order) → same key. */
export function faceKey(referenceImagePath: string, concerns: ProfileConcern[]) {
  const normalized = [...concerns]
    .sort((a, b) => a.concern.localeCompare(b.concern))
    .map((c) => [c.concern, c.severity, [...c.areas].sort(), c.visual ?? null]);
  return createHash("sha256").update(JSON.stringify([referenceImagePath, normalized])).digest("hex");
}

/** The face photo a profile is shown on: the account's face now (as simulations use), else the profile's. */
async function referenceFor(userId: string, profile: SkinProfileRow) {
  const [user] = await db.select({ faceModelId: users.faceModelId }).from(users).where(and(eq(users.id, userId), isNull(users.deletedAt)));
  const faceModelId = user?.faceModelId ?? profile.faceModelId;
  if (!faceModelId) return null;
  const [face] = await db
    .select({ path: faceModels.baseImagePath })
    .from(faceModels)
    .where(and(eq(faceModels.id, faceModelId), eq(faceModels.active, true)));
  return face?.path ?? null;
}

/**
 * The personalized face for a photo and a profile's concerns, asking for it to be made when it
 * doesn't exist yet (or was skipped as superseded). Idempotent: one row and one edit per key.
 */
export async function requestPersonalizedFace(
  userId: string,
  profileId: string,
  referenceImagePath: string,
  concerns: ProfileConcern[],
  options: { settle?: boolean } = {},
) {
  const key = faceKey(referenceImagePath, concerns);
  const [existing] = await db.select().from(personalizedFaces).where(and(eq(personalizedFaces.userId, userId), eq(personalizedFaces.key, key)));
  if (existing && existing.status !== "superseded") return existing;

  const [{ today }] = await db
    .select({ today: sql<number>`count(*)`.mapWith(Number) })
    .from(personalizedFaces)
    .where(
      and(
        eq(personalizedFaces.userId, userId),
        ne(personalizedFaces.status, "superseded"),
        gte(personalizedFaces.createdAt, sql`now() - interval '1 day'`),
      ),
    );
  const overCap = today >= DAILY_CAP;

  let row: PersonalizedFace | undefined;
  if (existing) {
    [row] = await db
      .update(personalizedFaces)
      .set({ status: overCap ? "failed" : "pending", errorCode: overCap ? "daily_limit" : null, updatedAt: new Date() })
      .where(and(eq(personalizedFaces.id, existing.id), eq(personalizedFaces.status, "superseded")))
      .returning();
    if (!row) return (await db.select().from(personalizedFaces).where(eq(personalizedFaces.id, existing.id)))[0];
  } else {
    [row] = await db
      .insert(personalizedFaces)
      .values({ userId, key, referenceImagePath, concerns, status: overCap ? "failed" : "pending", errorCode: overCap ? "daily_limit" : null })
      .onConflictDoNothing()
      .returning();
    // A concurrent request created it first.
    if (!row) return (await db.select().from(personalizedFaces).where(and(eq(personalizedFaces.userId, userId), eq(personalizedFaces.key, key))))[0];
  }
  if (row.status === "pending") {
    await inngest.send(personalizedFaceRequested.create({ userId, faceId: row.id, profileId, settle: options.settle ?? false }));
  }
  return row;
}

/** The face to show for a profile on the profile screen; null when the account has no face. */
export async function personalizedFaceForProfile(userId: string, profile: SkinProfileRow, options: { settle?: boolean } = {}) {
  const reference = await referenceFor(userId, profile);
  if (!reference) return null;
  const face = await requestPersonalizedFace(userId, profile.id, reference, profile.concerns, options);
  return { reference, face };
}

export type PersonalizedFaceDto = {
  /** pending: being made; ready: `url` shows it; failed: the screen shows the original face. */
  status: "pending" | "ready" | "failed";
  /** The face model's own photo (public path; the app builds its URL). */
  originalPath: string;
  /** The user's version, signed, at the requested width. */
  url: string | null;
};

export function personalizedFaceDto(reference: string, face: PersonalizedFace, width: number): PersonalizedFaceDto {
  return {
    status: face.status === "ready" ? "ready" : face.status === "failed" ? "failed" : "pending",
    originalPath: reference,
    url: face.status === "ready" && face.imagePath ? signedImageUrl(face.imagePath, width) : null,
  };
}

// ---- Making it (Inngest personalize-face steps) ---------------------------------------------------

/**
 * Whether the request still matters: its profile still shows these concerns (the user may have
 * changed a severity since). A skipped face is made again if the profile comes back to it.
 */
export async function claimPersonalizedFace(faceId: string, profileId: string) {
  const [face] = await db.select().from(personalizedFaces).where(eq(personalizedFaces.id, faceId));
  if (!face || face.status !== "pending") return false;
  const [profile] = await db.select({ concerns: skinProfiles.concerns }).from(skinProfiles).where(eq(skinProfiles.id, profileId));
  if (profile && faceKey(face.referenceImagePath, profile.concerns) !== face.key) {
    await db
      .update(personalizedFaces)
      .set({ status: "superseded", updatedAt: new Date() })
      .where(and(eq(personalizedFaces.id, faceId), eq(personalizedFaces.status, "pending")));
    return false;
  }
  return true;
}

export type AttemptOutcome = { ok: true; imagePath: string; usage: Usage } | { ok: false; code: string };

/** One paid edit of the face photo with the concerns, stored as a new private file. */
export async function generatePersonalizedAttempt(faceId: string, attempt: number, correction: DayZeroCorrection | null): Promise<AttemptOutcome> {
  const [face] = await db.select().from(personalizedFaces).where(eq(personalizedFaces.id, faceId));
  if (!face || face.status !== "pending") return { ok: false, code: "not_pending" };
  if (face.concerns.length === 0) return { ok: false, code: "no_concerns" };
  const original = await downloadImage(publicImageUrl(face.referenceImagePath, EDIT_INPUT));
  try {
    const result = await editImage({ task: "day0", image: original, prompt: dayZeroPrompt(face.concerns, correction), model: IMAGE_MODEL, quality: IMAGE_QUALITY, size: IMAGE_SIZE });
    const path = await uploadPrivateFile(`${userFolder(face.userId)}/faces/${face.id}-${attempt}.png`, result.image);
    return { ok: true, imagePath: path, usage: result.usage };
  } catch (err) {
    if (err instanceof ProviderError && !err.retryable) return { ok: false, code: `provider_${err.code}` };
    throw err;
  }
}

/**
 * Compares an edit with the face photo: the same person, and each concern visible at its
 * severity. If the check itself can't run, the edit is used (it was paid for).
 */
export async function checkPersonalized(faceId: string, imagePath: string) {
  const unmeasured = (reason: string) => ({ identityOk: true, coverage: 1, check: { skipped: reason } as Record<string, unknown> });
  const [face] = await db.select().from(personalizedFaces).where(eq(personalizedFaces.id, faceId));
  if (!face) return unmeasured("not_found");
  try {
    const answer = await structuredResponse({
      name: "day_zero_check",
      instructions: dayZeroCheckInstructions(),
      content: [
        { type: "input_text", text: dayZeroCheckInput(face.concerns) },
        { type: "input_image", image_url: publicImageUrl(face.referenceImagePath, "w-1024,f-jpg,q-90"), detail: "high" },
        { type: "input_image", image_url: signedOriginalUrl(imagePath, "w-1024,f-jpg,q-90"), detail: "high" },
      ],
      schema: DAY_ZERO_CHECK_SCHEMA,
    });
    const check = parseDayZeroCheck(answer.json);
    if (!check) return unmeasured("invalid_answer");
    const result = evaluateDayZero(face.concerns, check);
    return { identityOk: result.identityOk, coverage: result.coverage, check: { ...check, ...result, model: answer.model } as Record<string, unknown> };
  } catch (err) {
    console.warn("Personalized face check unavailable; using the edit:", err instanceof Error ? err.message : err);
    return unmeasured("unavailable");
  }
}

/** The finished face's image, or null while it isn't ready. */
export async function personalizedImagePath(faceId: string) {
  const [face] = await db.select({ status: personalizedFaces.status, imagePath: personalizedFaces.imagePath }).from(personalizedFaces).where(eq(personalizedFaces.id, faceId));
  return face?.status === "ready" ? face.imagePath : null;
}

/** Records the outcome: the chosen edit, or (null) failed, and the original face is shown. */
export async function settlePersonalizedFace(faceId: string, imagePath: string | null, check: Record<string, unknown>) {
  await db
    .update(personalizedFaces)
    .set(
      imagePath
        ? { status: "ready", imagePath, check, errorCode: null, updatedAt: new Date() }
        : { status: "failed", check, errorCode: "no_usable_edit", updatedAt: new Date() },
    )
    .where(and(eq(personalizedFaces.id, faceId), eq(personalizedFaces.status, "pending")));
}

/** Marks a face failed when its run gave up (the original face is shown instead). */
export async function failPersonalizedFace(faceId: string, errorCode: string) {
  await db
    .update(personalizedFaces)
    .set({ status: "failed", errorCode, updatedAt: new Date() })
    .where(and(eq(personalizedFaces.id, faceId), eq(personalizedFaces.status, "pending")));
}

export async function findPersonalizedFace(faceId: string) {
  const [face] = await db.select().from(personalizedFaces).where(eq(personalizedFaces.id, faceId));
  return face ?? null;
}
