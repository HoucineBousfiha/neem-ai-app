// Server-only: import from API routes and Inngest functions, never from app screens.
//
// The user's skin on their face model: the face photo (never modified) edited to show a skin
// profile's concerns. Made in the background as soon as a profile exists or changes, shown on the
// skin profile screen, and reused as the simulation's Day 0, so both show the same image for one
// paid edit.
import { createHash } from "node:crypto";

import { and, desc, eq, gte, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";

import { db } from "@/db";
import { faceModels, personalizedFaces, referenceInventories, skinProfiles, users, type PersonalizedFace, type SkinProfileRow } from "@/db/schema";
import type { ProfileConcern } from "@/lib/skin-profile";
import { FOCUS_SOURCE } from "@/lib/simulation-focus";
import { inngest, personalizedFaceRequested } from "@/inngest/client";
import { getAppConfig } from "@/lib/server/app-config";
import { hasPlus } from "@/lib/server/entitlements";
import {
  editedFaceOf,
  FACE_CROP,
  FACE_CROP_QUALITY,
  FACE_CROP_SIZE,
  FACE_VIEW,
  type FaceCrop,
  faceInputTransform,
  faceInventoryKey,
  isPlaced,
  parseFaceCrop,
  placeFace,
} from "@/lib/server/face-crop";
import { copyFile, downloadImage, publicImageUrl, signedImageUrl, signedOriginalUrl, uploadPrivateFile, userFolder } from "@/lib/server/imagekit";
import { EDIT_INPUT, editImage, IMAGE_MODEL, IMAGE_QUALITY, IMAGE_SIZE, ProviderError, structuredResponse, type Usage } from "@/lib/server/openai";
import { logTiming, stopwatch } from "@/lib/server/timing";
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
/**
 * Partial images streamed per edit, shown on the profile screen as the face takes shape. Measured
 * (Sunburst, high): the first at ~11 s and the second at ~22 s of a ~33 s edit, instead of nothing
 * until the end, for about 170 more output tokens (~$0.005).
 */
const PREVIEW_PARTIALS = 2;
/**
 * A face-only edit shows one: each preview is put back into the photo (two uploads), and the step
 * must stay within EAS Hosting's free-plan subrequests; a medium edit is also about half as long.
 */
const FACE_ONLY_PREVIEW_PARTIALS = 1;
/** Same photo and same concerns (in any order) → same key. */
export function faceKey(referenceImagePath: string, concerns: ProfileConcern[]) {
  const normalized = [...concerns]
    .sort((a, b) => a.concern.localeCompare(b.concern))
    .map((c) => [c.concern, c.severity, [...c.areas].sort(), c.visual ?? null]);
  return createHash("sha256").update(JSON.stringify([referenceImagePath, normalized])).digest("hex");
}

/**
 * The face photo a profile is shown on: the account's face now (as simulations use), else the
 * profile's. Without Plus, the profile's face first: the skin stays on the face it was described on
 * (the free simulation's), since showing it on another face is a new paid edit.
 */
async function referenceFor(userId: string, profile: SkinProfileRow) {
  const [user] = await db.select({ faceModelId: users.faceModelId }).from(users).where(and(eq(users.id, userId), isNull(users.deletedAt)));
  const current = user?.faceModelId ?? null;
  const moved = !!current && !!profile.faceModelId && current !== profile.faceModelId;
  const faceModelId = moved && !(await hasPlus(userId)) ? profile.faceModelId : (current ?? profile.faceModelId);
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

  // Someone already has this exact face and profile, checked in full: a copy, at once and unpaid.
  const reused = await reuseFace(userId, key);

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
  // Different skin states one user can have rendered per rolling day (each is a paid edit).
  const overCap = today >= (await getAppConfig()).dayZeroDailyCap;
  const outcome = reused
    ? { status: "ready" as const, imagePath: reused.imagePath, check: reused.check, errorCode: null, previewPath: null }
    : { status: overCap ? ("failed" as const) : ("pending" as const), errorCode: overCap ? "daily_limit" : null, previewPath: null };

  let row: PersonalizedFace | undefined;
  if (existing) {
    [row] = await db
      .update(personalizedFaces)
      .set({ ...outcome, updatedAt: new Date() })
      .where(and(eq(personalizedFaces.id, existing.id), eq(personalizedFaces.status, "superseded")))
      .returning();
    if (!row) return (await db.select().from(personalizedFaces).where(eq(personalizedFaces.id, existing.id)))[0];
  } else {
    [row] = await db
      .insert(personalizedFaces)
      .values({ userId, key, referenceImagePath, concerns, ...outcome })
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

/**
 * Another user's finished face for the same key (same face photo, same concerns, severities, areas
 * and looks), copied into this user's folder so it stays theirs whatever happens to the other
 * account. Only a face whose check found the same person and every concern at its severity is
 * reused. Its inventory comes along, so planning on it is cached too. Null when there is none or
 * the copy fails (the face is then made as usual).
 */
async function reuseFace(userId: string, key: string) {
  const [source] = await db
    .select({ id: personalizedFaces.id, imagePath: personalizedFaces.imagePath, check: personalizedFaces.check })
    .from(personalizedFaces)
    .where(
      and(
        eq(personalizedFaces.key, key),
        ne(personalizedFaces.userId, userId),
        eq(personalizedFaces.status, "ready"),
        isNotNull(personalizedFaces.imagePath),
        sql`${personalizedFaces.check}->>'identityOk' = 'true'`,
        sql`(${personalizedFaces.check}->>'coverage')::numeric >= 1`,
      ),
    )
    .orderBy(desc(personalizedFaces.updatedAt))
    .limit(1);
  if (!source?.imagePath) return null;
  try {
    const folder = `${userFolder(userId)}/faces`;
    const imagePath = await copyFile(source.imagePath, folder);
    // A face-only Day 0's next edit starts from the edited face beside it (see face-crop).
    if (isPlaced(source.imagePath)) await copyFile(editedFaceOf(source.imagePath), folder);
    // Its readings (of the whole photo, and of the face alone) come along under the copy's path.
    const keys = { [source.imagePath]: imagePath, [faceInventoryKey(source.imagePath)]: faceInventoryKey(imagePath) };
    const inventories = await db.select().from(referenceInventories).where(inArray(referenceInventories.imagePath, Object.keys(keys)));
    if (inventories.length > 0) {
      await db
        .insert(referenceInventories)
        .values(inventories.map((i) => ({ imagePath: keys[i.imagePath], inventory: i.inventory, model: i.model })))
        .onConflictDoNothing();
    }
    logTiming("day0_reused", { source: source.id });
    return { imagePath, check: { ...source.check, reused_from: source.id } as Record<string, unknown> };
  } catch (err) {
    console.warn("Reusing a personalized face failed; making it:", err instanceof Error ? err.message : err);
    return null;
  }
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
  /** While pending: the edit taking shape (a partial image, not yet checked), signed; else null. */
  previewUrl: string | null;
};

export function personalizedFaceDto(reference: string, face: PersonalizedFace, width: number): PersonalizedFaceDto {
  const pending = face.status === "pending";
  return {
    status: face.status === "ready" ? "ready" : face.status === "failed" ? "failed" : "pending",
    originalPath: reference,
    url: face.status === "ready" && face.imagePath ? signedImageUrl(face.imagePath, width) : null,
    previewUrl: pending && face.previewPath ? signedImageUrl(face.previewPath, width) : null,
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

/** The face model photo's crop, when its edits send the face alone (see face-crop). */
export async function referenceCrop(referenceImagePath: string) {
  if (!FACE_CROP) return null;
  const [model] = await db.select({ framing: faceModels.framing }).from(faceModels).where(eq(faceModels.baseImagePath, referenceImagePath));
  return parseFaceCrop(model?.framing);
}

/** One paid edit of the face photo with the concerns, stored as a new private file. */
export async function generatePersonalizedAttempt(faceId: string, attempt: number, correction: DayZeroCorrection | null): Promise<AttemptOutcome> {
  const [face] = await db.select().from(personalizedFaces).where(eq(personalizedFaces.id, faceId));
  if (!face || face.status !== "pending") return { ok: false, code: "not_pending" };
  if (face.concerns.length === 0) return { ok: false, code: "no_concerns" };
  const crop = await referenceCrop(face.referenceImagePath);
  const size = crop ? FACE_CROP_SIZE : IMAGE_SIZE;
  const quality = crop ? FACE_CROP_QUALITY : IMAGE_QUALITY;
  const timing = stopwatch("day0_attempt", { faceId, attempt, correction, model: IMAGE_MODEL, quality, size, faceOnly: !!crop });
  try {
    const original = await timing.stage("reference", () =>
      downloadImage(publicImageUrl(face.referenceImagePath, crop ? faceInputTransform(crop) : EDIT_INPUT)),
    );
    // Partials are stored one after another, so the latest always lands last; never waited on.
    let previews: Promise<void> = Promise.resolve();
    const onPartial = (image: string, index: number) => {
      previews = previews.then(() => storePreview(face, crop, attempt, index, image));
    };
    const result = await timing.stage("generate", () =>
      editImage({
        task: "day0",
        image: original,
        prompt: dayZeroPrompt(face.concerns, correction, !!crop),
        model: IMAGE_MODEL,
        quality,
        size,
        partialImages: crop ? FACE_ONLY_PREVIEW_PARTIALS : PREVIEW_PARTIALS,
        onPartial,
      }),
    );
    const name = `${userFolder(face.userId)}/faces/${face.id}-${attempt}`;
    const path = await timing.stage("store", () =>
      crop ? placeFace(face.referenceImagePath, crop, result.imageBase64, name) : uploadPrivateFile(`${name}.png`, result.imageBase64),
    );
    await previews;
    timing.done({ ok: true });
    return { ok: true, imagePath: path, usage: result.usage };
  } catch (err) {
    timing.done({ ok: false, error: err instanceof ProviderError ? err.code : "error" });
    if (err instanceof ProviderError && !err.retryable) return { ok: false, code: `provider_${err.code}` };
    throw err;
  }
}

/**
 * One partial image of the edit being made, shown on the profile screen while the face is pending
 * (the edit isn't checked yet, so it never replaces the face model's photo anywhere else). Best
 * effort: a preview that can't be stored is skipped. A face-only edit's preview is put back into
 * the photo too, so the screen shows the whole portrait taking shape.
 */
async function storePreview(face: PersonalizedFace, crop: FaceCrop | null, attempt: number, index: number, image: string) {
  try {
    const name = `${userFolder(face.userId)}/faces/${face.id}-${attempt}-p${index}`;
    const path = crop ? await placeFace(face.referenceImagePath, crop, image, name) : await uploadPrivateFile(`${name}.png`, image);
    await db
      .update(personalizedFaces)
      .set({ previewPath: path })
      .where(and(eq(personalizedFaces.id, face.id), eq(personalizedFaces.status, "pending")));
  } catch (err) {
    console.warn("Storing a face preview failed:", err instanceof Error ? err.message : err);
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
  // A face-only edit is checked on the face alone, both images cut the same way.
  const crop = isPlaced(imagePath) ? await referenceCrop(face.referenceImagePath) : null;
  const view = crop ? faceInputTransform(crop, FACE_VIEW) : "w-1024,f-jpg,q-90";
  const timing = stopwatch("day0_check", { faceId, faceOnly: !!crop });
  try {
    const answer = await timing.stage("check", () => structuredResponse({
      name: "day_zero_check",
      instructions: dayZeroCheckInstructions(),
      content: [
        { type: "input_text", text: dayZeroCheckInput(face.concerns) },
        { type: "input_image", image_url: publicImageUrl(face.referenceImagePath, view), detail: "high" },
        { type: "input_image", image_url: signedOriginalUrl(imagePath, view), detail: "high" },
      ],
      schema: DAY_ZERO_CHECK_SCHEMA,
    }));
    const check = parseDayZeroCheck(answer.json);
    if (!check) return unmeasured("invalid_answer");
    const result = evaluateDayZero(face.concerns, check);
    timing.done({ identityOk: result.identityOk, coverage: result.coverage });
    return { identityOk: result.identityOk, coverage: result.coverage, check: { ...check, ...result, model: answer.model } as Record<string, unknown> };
  } catch (err) {
    console.warn("Personalized face check unavailable; using the edit:", err instanceof Error ? err.message : err);
    return unmeasured("unavailable");
  }
}

/** Records the outcome: the chosen edit, or (null) failed, and the original face is shown. */
export async function settlePersonalizedFace(faceId: string, imagePath: string | null, check: Record<string, unknown>) {
  // Last written when it was requested (nothing writes a pending face until now).
  const [requested] = await db.select({ at: personalizedFaces.updatedAt }).from(personalizedFaces).where(eq(personalizedFaces.id, faceId));
  const [settled] = await db
    .update(personalizedFaces)
    .set(
      imagePath
        ? { status: "ready", imagePath, check, errorCode: null, updatedAt: new Date() }
        : { status: "failed", check, errorCode: "no_usable_edit", updatedAt: new Date() },
    )
    .where(and(eq(personalizedFaces.id, faceId), eq(personalizedFaces.status, "pending")))
    .returning({ id: personalizedFaces.id });
  // What the user waits for on the profile screen: from the request (queue and retries included) to the face.
  if (settled && requested) {
    logTiming("day0_total", { faceId, ready: imagePath !== null, totalMs: Date.now() - requested.at.getTime() });
  }
}

/** Marks a face failed when its run gave up (the original face is shown instead). */
export async function failPersonalizedFace(faceId: string, errorCode: string) {
  await db
    .update(personalizedFaces)
    .set({ status: "failed", errorCode, updatedAt: new Date() })
    .where(and(eq(personalizedFaces.id, faceId), eq(personalizedFaces.status, "pending")));
}

/** Made from the answers about one product: it shows just those, so nothing on it needs reading (focusInventory). */
export async function fromAnswers(profileId: string) {
  const [profile] = await db.select({ source: skinProfiles.source }).from(skinProfiles).where(eq(skinProfiles.id, profileId));
  return profile?.source === FOCUS_SOURCE;
}

export async function findPersonalizedFace(faceId: string) {
  const [face] = await db.select().from(personalizedFaces).where(eq(personalizedFaces.id, faceId));
  return face ?? null;
}
