// Server-only: import from API routes and Inngest functions, never from app screens.
import { and, desc, eq, gt, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  catalogProducts,
  faceModels,
  personalizedFaces,
  productScans,
  productsToTry,
  referenceInventories,
  simulationFrames,
  simulations,
  skinProfiles,
  users,
  type ProductScan,
  type Simulation,
  type SimulationFrame,
  type SkinProfileRow,
} from "@/db/schema";
import { type FaceFraming, parseFaceFraming } from "@/lib/face-framing";
import { WIDTH_BUCKETS } from "@/lib/image-widths";
import { cropOf, parseInventory, type ReferenceInventory } from "@/lib/reference-inventory";
import { type Relevance, unverifiedFields } from "@/lib/product-analysis";
import { isUuid, type LabelDirections } from "@/lib/routine-schedule";
import { FOCUS_SOURCE, focusInventory, focusSummaries, parseFocusAnswers, focusOf } from "@/lib/simulation-focus";
import { buildSimulationPlan, concernLooks, type GeneratedDay, GENERATED_DAYS, type SimulationPlan } from "@/lib/simulation-plan";
import type { ProfileConcern } from "@/lib/skin-profile";
import { buildTimelineInsights } from "@/lib/timeline-insights";
import { aiDay, getAppConfig, isPaused } from "@/lib/server/app-config";
import { hasPlus } from "@/lib/server/entitlements";
import { trackEvent } from "@/lib/server/events";
import {
  editedFaceInputTransform,
  editedFaceOf,
  FACE_CROP,
  FACE_CROP_QUALITY,
  FACE_CROP_SIZE,
  FACE_VIEW,
  faceBox,
  type FaceCrop,
  faceInputTransform,
  faceInventoryKey,
  isPlaced,
  parseFaceCrop,
  placeFace,
} from "@/lib/server/face-crop";
import { alignment, blendPng, decodePng } from "@/lib/server/frame-blend";
import { logTiming, stopwatch } from "@/lib/server/timing";
import { ALLOWANCE_WINDOW_MS, allowanceFrom, freeAllowanceFrom, type SimulationAllowance } from "@/lib/simulation-allowance";
import { copyFile, downloadImage, publicImageUrl, signedImageUrl, signedOriginalUrl, uploadPrivateFile, userFolder } from "@/lib/server/imagekit";
import {
  EDIT_INPUT,
  editImage,
  IMAGE_TIERS,
  ProviderError,
  type InputContent,
  REFERENCE_MODEL,
  structuredResponse,
  TEXT_MODEL,
  type Usage,
} from "@/lib/server/openai";
import { canSimulate, ensureRelevance, findScan } from "@/lib/server/product-scans";
import { faceKey, referenceCrop, requestPersonalizedFace } from "@/lib/server/personalized-faces";
import { concernNames, focusWords } from "@/lib/server/focus-words";
import { findSkinProfile, saveFocusProfile } from "@/lib/server/skin-profiles";
import {
  type Correction,
  editPrompt,
  evaluateChange,
  type FinalMeasure,
  finishFor,
  FRAME_CHECK_SCHEMA,
  holdToFinal,
  frameCheckInput,
  frameCheckInstructions,
  identityHolds,
  INVENTORY_SCHEMA,
  inventoryInstructions,
  isLocale,
  type Locale,
  parseFrameCheck,
  shareOfFinal,
  SUMMARIES_SCHEMA,
  summariesInput,
  summariesInstructions,
} from "@/lib/server/simulation-prompts";

/** Paid generations allowed per frame over the simulation's life (first run, check retries, user retries). */
export const MAX_FRAME_ATTEMPTS = 5;
/** Generations per frame in one run: the first, plus up to two more with a correction when the check fails. */
export const ATTEMPTS_PER_RUN = 3;

const ACTIVE = ["queued", "planning", "generating"] as const;

/**
 * The free simulation makes Day 0 and Day 90 only: the middle of the timeline is part of Neem Plus,
 * so these frames are created locked and not paid for until the user subscribes and unlocks them.
 */
export const FREE_LOCKED_DAYS: readonly GeneratedDay[] = [30, 60];

/** Frames a run should still generate: not completed, and not locked behind Neem Plus. */
const toGenerate = (frames: SimulationFrame[]) =>
  GENERATED_DAYS.filter((day) => {
    const status = frames.find((f) => f.day === day)?.status;
    return status !== "completed" && status !== "locked";
  });

// ---- What the app receives ------------------------------------------------------------------------

export type Widths = { full: number; thumb: number };

/** Image widths the app asks for (physical pixels), snapped to the shared buckets. */
export function parseWidths(params: URLSearchParams): Widths {
  const width = (name: string, fallback: number) => {
    const n = Number(params.get(name));
    return Number.isFinite(n) && n > 0 ? (WIDTH_BUCKETS.find((w) => w >= n) ?? WIDTH_BUCKETS.at(-1)!) : fallback;
  };
  return { full: width("w", 1290), thumb: width("t", 256) };
}

export type FrameDto = {
  day: 0 | GeneratedDay;
  /** locked: part of Neem Plus (the free simulation's Day 30 and 60); never generated. */
  status: "completed" | "pending" | "generating" | "failed" | "locked";
  /** The face model's own public photo (the app builds its URL): Day 0 when it wasn't personalized. */
  imagePath: string | null;
  /** Private images (the personalized Day 0, generated days): signed URLs for the requested widths. */
  url: string | null;
  thumbUrl: string | null;
};

export type SimulationDto = {
  id: string;
  status: Simulation["status"];
  errorCode: string | null;
  createdAt: string;
  completedAt: string | null;
  savedAt: string | null;
  /** Failed frames can be generated again (the paid-attempt budget isn't spent). */
  canRetry: boolean;
  /** Some days are locked behind Neem Plus (the free simulation's Day 30 and 60). */
  locked: boolean;
  /** The user asked for a push when it's ready (cleared once sent). */
  notifyWhenReady: boolean;
  /**
   * It can be saved (and get a routine): its Day 90 result exists. True for every finished
   * simulation, and still true while unlocked days are being made or after they failed, so the
   * flow never waits on, or gets stuck behind, the extra days.
   */
  canSave: boolean;
  faceModel: { id: string; gender: "female" | "male"; imagePath: string; framing: FaceFraming | null };
  frames: FrameDto[];
  /** The skin profile it was made with: a new simulation (another product) can start from it. */
  skinProfileId: string;
  profile: ProfileConcern[];
  product: {
    scanId: string;
    productId: string | null;
    name: string | null;
    brand: string | null;
    category: string | null;
    verified: boolean;
    unverified: string[];
    /** The product's photo; null for a listing without images. */
    imageUrl: string | null;
    /** The AI's usage plan for the product (its routine's "Follow product recommendations"); null on older scans. */
    usage: LabelDirections | null;
  };
  relevance: Pick<Relevance, "score" | "targeted"> | null;
  /** Started from a marketplace listing that is still on sale: its page, to see the offers. */
  listing: { slug: string } | null;
  /** Day 0 is settled: the face model with the user's skin profile applied (or its own photo). */
  dayZeroReady: boolean;
  /** Day 0 shows the user's described skin (false: the face model's own photo). */
  personalized: boolean;
  /** The timeline plan exists (the "matching with your skin profile" step is done). */
  planned: boolean;
  /** True when no concern had support: the timeline is a deliberately minimal scenario. */
  conservative: boolean;
  summaries: Record<"day0" | "day30" | "day60" | "day90", string> | null;
  locale: string;
};

type Loaded = {
  sim: Simulation;
  frames: SimulationFrame[];
  face: { id: string; gender: "female" | "male"; baseImagePath: string; framing: unknown };
  profile: ProfileConcern[];
  scan: typeof productScans.$inferSelect;
  /** Before Day 0 is settled: the user's personalized face if it's ready (it usually is). */
  dayZeroPreview: string | null;
  /** The listing it was started from, while that product is on sale. */
  listingSlug: string | null;
};

/** Day 0 as the app should show it: settled, or the personalized face about to become it. */
const shownDayZero = (loaded: Loaded) => loaded.sim.dayZeroImagePath ?? loaded.dayZeroPreview ?? loaded.sim.referenceImagePath;

/** The user's Day 0: the personalized edit once made, otherwise the face model's own photo. */
export const dayZeroOf = (sim: Simulation) => sim.dayZeroImagePath ?? sim.referenceImagePath;

/** A full-size URL of one of the simulation's images for the models (public face photo or private file). */
function modelUrl(sim: Simulation, path: string, transform = "orig-true") {
  return path === sim.referenceImagePath ? publicImageUrl(path, transform) : signedOriginalUrl(path, transform);
}

/** A finished frame showing an existing image: the public face photo by path, private files signed. */
function imageFrame(sim: Simulation, day: 0 | GeneratedDay, path: string, widths: Widths): FrameDto {
  if (path === sim.referenceImagePath) return { day, status: "completed", imagePath: path, url: null, thumbUrl: null };
  return { day, status: "completed", imagePath: null, url: signedImageUrl(path, widths.full), thumbUrl: signedImageUrl(path, widths.thumb) };
}

function frameDto(loaded: Loaded, day: GeneratedDay, widths: Widths): FrameDto {
  const frame = loaded.frames.find((f) => f.day === day);
  const path = frame?.status === "completed" ? frame.imagePath : null;
  // A day planned without any change shows the Day 0 image itself, not a re-rendered copy.
  if (path && path === dayZeroOf(loaded.sim)) return imageFrame(loaded.sim, day, path, widths);
  return {
    day,
    status: frame?.status ?? "pending",
    imagePath: null,
    url: path ? signedImageUrl(path, widths.full) : null,
    thumbUrl: path ? signedImageUrl(path, widths.thumb) : null,
  };
}

export function simulationDto(loaded: Loaded, widths: Widths): SimulationDto {
  const { sim, face, profile, scan } = loaded;
  // What the simulation was made with; older ones (before snapshots) read the scan.
  const product = sim.productSnapshot ?? {
    productId: scan.productId,
    name: scan.extraction.name,
    brand: scan.extraction.brand,
    category: scan.extraction.category,
    verified: scan.verified,
    unverified: unverifiedFields(scan.extraction),
    imagePath: scan.frontImagePath,
  };
  const relevance = sim.relevance ?? scan.relevance;
  const failedFrames = loaded.frames.filter((f) => f.status === "failed");
  return {
    id: sim.id,
    status: sim.status,
    errorCode: sim.errorCode,
    createdAt: sim.createdAt.toISOString(),
    completedAt: sim.completedAt?.toISOString() ?? null,
    savedAt: sim.savedAt?.toISOString() ?? null,
    canRetry:
      sim.status === "failed" &&
      (failedFrames.length === 0 || failedFrames.some((f) => f.attempts < MAX_FRAME_ATTEMPTS)),
    locked: loaded.frames.some((f) => f.status === "locked"),
    notifyWhenReady: sim.notifyWhenReady,
    canSave: hasFinalDay(loaded.frames),
    faceModel: { id: face.id, gender: face.gender, imagePath: sim.referenceImagePath, framing: parseFaceFraming(face.framing) },
    frames: [
      // Day 0: the user's personalized face (the face model's own photo if it couldn't be made).
      imageFrame(sim, 0, shownDayZero(loaded), widths),
      ...GENERATED_DAYS.map((day) => frameDto(loaded, day, widths)),
    ],
    skinProfileId: sim.skinProfileId,
    profile,
    product: {
      scanId: scan.id,
      productId: product.productId,
      name: product.name,
      brand: product.brand,
      category: product.category,
      verified: product.verified,
      unverified: product.unverified,
      imageUrl: product.imagePath ? signedImageUrl(product.imagePath, widths.thumb) : null,
      usage: scan.extraction.usage ?? null,
    },
    relevance: relevance ? { score: relevance.score, targeted: relevance.targeted } : null,
    listing: loaded.listingSlug ? { slug: loaded.listingSlug } : null,
    dayZeroReady: sim.dayZeroImagePath !== null || sim.plan !== null,
    personalized: shownDayZero(loaded) !== sim.referenceImagePath,
    planned: sim.plan !== null,
    conservative: sim.plan?.conservative ?? false,
    summaries: sim.summaries,
    locale: sim.locale,
  };
}

async function load(sim: Simulation): Promise<Loaded> {
  const [frames, [face], [profile], [scan], [listing]] = await Promise.all([
    db.select().from(simulationFrames).where(eq(simulationFrames.simulationId, sim.id)),
    db
      .select({ id: faceModels.id, gender: faceModels.gender, baseImagePath: faceModels.baseImagePath, framing: faceModels.framing })
      .from(faceModels)
      .where(eq(faceModels.id, sim.faceModelId)),
    db.select({ concerns: skinProfiles.concerns }).from(skinProfiles).where(eq(skinProfiles.id, sim.skinProfileId)),
    db.select().from(productScans).where(eq(productScans.id, sim.productScanId)),
    sim.catalogProductId
      ? db
          .select({ slug: catalogProducts.slug })
          .from(catalogProducts)
          .where(and(eq(catalogProducts.id, sim.catalogProductId), eq(catalogProducts.status, "published")))
      : Promise.resolve([]),
  ]);
  let dayZeroPreview: string | null = null;
  if (!sim.dayZeroImagePath) {
    const [ready] = await db
      .select({ imagePath: personalizedFaces.imagePath })
      .from(personalizedFaces)
      .where(
        and(
          eq(personalizedFaces.userId, sim.userId),
          eq(personalizedFaces.key, faceKey(sim.referenceImagePath, profile.concerns)),
          eq(personalizedFaces.status, "ready"),
        ),
      );
    dayZeroPreview = ready?.imagePath ?? null;
  }
  return { sim, frames, face, profile: profile.concerns, scan, dayZeroPreview, listingSlug: listing?.slug ?? null };
}

/** One of the user's simulations, or null when it doesn't exist or belongs to someone else. */
export async function findSimulation(userId: string, id: unknown) {
  if (!isUuid(id)) return null;
  const [row] = await db.select().from(simulations).where(and(eq(simulations.id, id), eq(simulations.userId, userId)));
  return row ?? null;
}

export async function getSimulation(userId: string, id: unknown, widths: Widths) {
  const sim = await findSimulation(userId, id);
  return sim ? simulationDto(await load(sim), widths) : null;
}

/**
 * Detailed timeline insights (Neem Plus, checked by the route): what each concern does on Day 30,
 * 60 and 90 and why, from the plan and relevance the simulation was made with. Null while there is
 * no plan yet, or when the simulation isn't the user's.
 */
export async function simulationInsights(userId: string, id: unknown) {
  const sim = await findSimulation(userId, id);
  if (!sim?.plan) return null;
  const [[profile], [scan]] = await Promise.all([
    db.select({ concerns: skinProfiles.concerns }).from(skinProfiles).where(eq(skinProfiles.id, sim.skinProfileId)),
    db.select({ relevance: productScans.relevance }).from(productScans).where(eq(productScans.id, sim.productScanId)),
  ]);
  return { ...buildTimelineInsights(profile?.concerns ?? [], sim.relevance ?? scan?.relevance ?? null, sim.plan), locale: sim.locale };
}

export type SimulationInsightsDto = NonNullable<Awaited<ReturnType<typeof simulationInsights>>>;

/**
 * The user's simulations, newest first: saved ones (History: every simulation whose result
 * exists, saved automatically), or the one in progress (so the app can take the user back to it
 * after a relaunch; it may be saved already while days unlocked with Neem Plus are made).
 */
export async function listSimulations(userId: string, which: "saved" | "open", widths: Widths) {
  const rows = await db
    .select()
    .from(simulations)
    .where(
      and(
        eq(simulations.userId, userId),
        which === "saved" ? isNotNull(simulations.savedAt) : inArray(simulations.status, [...ACTIVE]),
      ),
    )
    .orderBy(desc(simulations.createdAt))
    .limit(which === "saved" ? 50 : 1);
  return Promise.all(rows.map(async (sim) => simulationDto(await load(sim), widths)));
}

// ---- Starting a simulation ---------------------------------------------------------------------------

type CreateError =
  | "invalid_profile"
  | "invalid_answers"
  | "nothing_to_show"
  | "profile_not_confirmed"
  | "invalid_scan"
  | "product_not_usable"
  | "no_face_model"
  | "daily_limit"
  | "simulation_in_progress"
  | "account_not_ready"
  | "ai_paused";

export type CreateResult =
  | { simulation: Simulation; created: boolean }
  | { error: CreateError; simulationId?: string; nextAt?: string | null };

/**
 * A Neem Plus member's simulations right now (see simulation-allowance): those started with Plus
 * in the last 24 hours that didn't fail. The free simulation doesn't count, nor does unlocking its
 * days. Read from the rows themselves, so there is no counter to drift or double-count.
 */
export async function plusAllowance(userId: string, now = new Date()): Promise<SimulationAllowance> {
  const rows = await db
    .select({ createdAt: simulations.createdAt })
    .from(simulations)
    .where(
      and(
        eq(simulations.userId, userId),
        eq(simulations.usedFreeCredit, false),
        ne(simulations.status, "failed"),
        gt(simulations.createdAt, new Date(now.getTime() - ALLOWANCE_WINDOW_MS)),
      ),
    );
  return allowanceFrom(
    rows.map((r) => r.createdAt),
    now,
    (await getAppConfig()).plusDailySimulations,
  );
}

/**
 * The free simulations left today, for an account without Neem Plus: one a day for everyone, with a
 * Neem product or a photo (PLAN.md 7.15). A failed one doesn't count.
 */
export async function freeAllowance(userId: string, now = new Date()): Promise<SimulationAllowance> {
  const usedToday = await db.$count(
    simulations,
    and(
      eq(simulations.userId, userId),
      eq(simulations.usedFreeCredit, true),
      ne(simulations.status, "failed"),
      sql`(${simulations.createdAt} at time zone 'Africa/Casablanca')::date = ${aiDay}`,
    ),
  );
  return freeAllowanceFrom(usedToday, now, (await getAppConfig()).freeDailySimulations);
}

const isUniqueViolation = (err: unknown) => {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
};

/**
 * Their own finished simulation of this marketplace product, same answers and same face: opened
 * again as it is, rather than spending today's simulation on the same picture.
 */
async function sameResult(userId: string, profile: SkinProfileRow, scan: ProductScan, faceModelId: string | null) {
  if (!scan.catalogProductId || !faceModelId) return null;
  const [seen] = await db
    .select()
    .from(simulations)
    .where(
      and(
        eq(simulations.userId, userId),
        eq(simulations.skinProfileId, profile.id),
        eq(simulations.catalogProductId, scan.catalogProductId),
        eq(simulations.faceModelId, faceModelId),
        eq(simulations.status, "completed"),
      ),
    )
    .orderBy(desc(simulations.createdAt))
    .limit(1);
  return seen ?? null;
}

/**
 * "Continue" on the relevance screen, or "See it on me" with the answers. Checks ownership, the confirmed profile, the product and
 * the user's right to a new simulation (Plus, or the unused free credit), then records the
 * simulation and its frames. The same `requestId` always returns the same simulation, and the
 * database refuses a second simulation in progress, so repeated taps never start two.
 */
export async function createSimulation(
  userId: string,
  input: { requestId: string; skinProfileId: unknown; productScanId: unknown; answers?: unknown; locale: Locale },
): Promise<CreateResult> {
  const [existing] = await db
    .select()
    .from(simulations)
    .where(and(eq(simulations.userId, userId), eq(simulations.requestId, input.requestId)));
  if (existing) return { simulation: existing, created: false };
  // Switched off in app_config: nothing new starts (a repeated request above still answers).
  if (await isPaused("simulations")) return { error: "ai_paused" };

  const [user] = await db
    .select({
      faceModelId: users.faceModelId,
    })
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)));
  if (!user) return { error: "account_not_ready" };

  const scan = await findScan(userId, input.productScanId);
  if (!scan) return { error: "invalid_scan" };
  if (!canSimulate(scan)) return { error: "product_not_usable" };
  // The answers about this product (PLAN.md 7.15), or the skin the person described.
  let profile: SkinProfileRow | null;
  if (input.answers !== undefined) {
    const focus = focusOf(scan.extraction);
    const answers = focus && parseFocusAnswers(input.answers, focus);
    if (!answers) return { error: "invalid_answers" };
    const saved = await saveFocusProfile(userId, focus, answers, input.locale);
    if (saved === "account_not_ready") return { error: saved };
    if (!saved) return { error: "nothing_to_show" };
    profile = saved;
    const seen = await sameResult(userId, saved, scan, user.faceModelId);
    if (seen) return { simulation: seen, created: false };
  } else {
    profile = await findSkinProfile(userId, input.skinProfileId);
  }
  if (!profile) return { error: "invalid_profile" };
  if (!profile.confirmedAt) return { error: "profile_not_confirmed" };

  // The face picked on the account now; Day 0 is its base image, as stored right now.
  const faceModelId = user.faceModelId ?? profile.faceModelId;
  if (!faceModelId) return { error: "no_face_model" };
  const [face] = await db
    .select({ id: faceModels.id, baseImagePath: faceModels.baseImagePath, framing: faceModels.framing })
    .from(faceModels)
    .where(and(eq(faceModels.id, faceModelId), eq(faceModels.active, true)));
  if (!face || !parseFaceFraming(face.framing)) return { error: "no_face_model" };

  const [active] = await db
    .select({ id: simulations.id })
    .from(simulations)
    .where(and(eq(simulations.userId, userId), inArray(simulations.status, [...ACTIVE])));
  if (active) return { error: "simulation_in_progress", simulationId: active.id };

  // Neem Plus's simulations for the last 24 hours, or the day's free one.
  const pro = await hasPlus(userId);
  let usedFreeCredit = false;
  if (pro) {
    // Race-free with the insert below: a simulation stays in progress for tens of seconds, and the
    // database allows one in progress per user, so two requests counted at the same moment can't
    // both be recorded; once one is, every later count includes it. A repeated request
    // (same requestId) returned above, before counting: a double tap never uses two.
    const allowance = await plusAllowance(userId);
    if (allowance.remaining === 0) return { error: "daily_limit", nextAt: allowance.nextAt };
  } else {
    const allowance = await freeAllowance(userId);
    if (allowance.remaining === 0) return { error: "daily_limit", nextAt: allowance.nextAt };
    usedFreeCredit = true;
  }

  // The free credit and Plus generate with different image settings (see IMAGE_TIERS).
  const image = IMAGE_TIERS[usedFreeCredit ? "free" : "plus"];

  let simulation: Simulation;
  try {
    [simulation] = await db
      .insert(simulations)
      .values({
        userId,
        requestId: input.requestId,
        faceModelId: face.id,
        referenceImagePath: face.baseImagePath,
        skinProfileId: profile.id,
        productScanId: scan.id,
        // Simulate on a listing: the marketplace product, to come back to its offers afterwards.
        source: scan.catalogProductId ? "listing" : "scan",
        catalogProductId: scan.catalogProductId,
        // Frozen now: later corrections of the scan never change this simulation.
        productSnapshot: {
          productId: scan.productId,
          name: scan.extraction.name,
          brand: scan.extraction.brand,
          category: scan.extraction.category,
          verified: scan.verified,
          unverified: unverifiedFields(scan.extraction),
          imagePath: scan.frontImagePath,
        },
        locale: input.locale,
        usedFreeCredit,
        imageModel: image.model,
        imageQuality: image.quality,
        imageSize: image.size,
        textModel: TEXT_MODEL,
      })
      .returning();
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    // A concurrent request won the race: return what it made, or the simulation in progress.
    const [winner] = await db
      .select()
      .from(simulations)
      .where(and(eq(simulations.userId, userId), eq(simulations.requestId, input.requestId)));
    if (winner) return { simulation: winner, created: false };
    const [running] = await db
      .select({ id: simulations.id })
      .from(simulations)
      .where(and(eq(simulations.userId, userId), inArray(simulations.status, [...ACTIVE])));
    return { error: "simulation_in_progress", simulationId: running?.id };
  }
  await db
    .insert(simulationFrames)
    .values(
      GENERATED_DAYS.map((day) => ({
        simulationId: simulation.id,
        day,
        // The free simulation: Day 0 and Day 90 only, the rest waits for Neem Plus.
        ...(usedFreeCredit && FREE_LOCKED_DAYS.includes(day) && { status: "locked" as const }),
      })),
    )
    .onConflictDoNothing();
  // It no longer waits to be tried (products kept on the website for the app).
  if (scan.catalogProductId) await db.delete(productsToTry).where(and(eq(productsToTry.userId, userId), eq(productsToTry.productId, scan.catalogProductId)));
  await trackEvent(userId, "simulation_started", { tier: usedFreeCredit ? "free" : "plus" }, `simulation_started:${simulation.id}`);
  return { simulation, created: true };
}

type RetryResult =
  | { simulation: Simulation; days: GeneratedDay[] }
  | { error: "not_found" | "not_failed" | "attempt_limit" | "simulation_in_progress" | "daily_limit" | "ai_paused"; nextAt?: string | null };

/**
 * Retry after a failure: only frames that aren't completed are queued again; finished frames stay
 * and are never paid for twice. Refused once a frame has used its paid-attempt budget.
 */
export async function retrySimulation(userId: string, id: unknown): Promise<RetryResult> {
  const sim = await findSimulation(userId, id);
  if (!sim) return { error: "not_found" };
  if (sim.status !== "failed") return { error: "not_failed" };
  if (await isPaused("simulations")) return { error: "ai_paused" };
  const frames = await db.select().from(simulationFrames).where(eq(simulationFrames.simulationId, sim.id));
  const days = toGenerate(frames);
  if (frames.some((f) => days.includes(f.day as GeneratedDay) && f.attempts >= MAX_FRAME_ATTEMPTS)) {
    return { error: "attempt_limit" };
  }
  // A failed simulation gave its slot back; retrying it within the day takes one again.
  if (sim.createdAt.getTime() > Date.now() - ALLOWANCE_WINDOW_MS) {
    const allowance = await (sim.usedFreeCredit ? freeAllowance(userId) : plusAllowance(userId));
    if (allowance.remaining === 0) return { error: "daily_limit", nextAt: allowance.nextAt };
  }
  try {
    const [updated] = await db
      .update(simulations)
      .set({ status: "queued", errorCode: null, updatedAt: new Date() })
      .where(and(eq(simulations.id, sim.id), eq(simulations.status, "failed")))
      .returning();
    if (!updated) return { error: "not_failed" };
    await db
      .update(simulationFrames)
      .set({ status: "pending", errorCode: null, updatedAt: new Date() })
      .where(and(eq(simulationFrames.simulationId, sim.id), inArray(simulationFrames.status, ["failed", "pending", "generating"])));
    return { simulation: updated, days };
  } catch (err) {
    if (isUniqueViolation(err)) return { error: "simulation_in_progress" };
    throw err;
  }
}

type UnlockResult =
  | { simulation: Simulation; queued: boolean }
  | { error: "not_found" | "plus_required" | "not_finished" | "simulation_in_progress" | "ai_paused" };

/**
 * Neem Plus unlocks the rest of a free simulation's timeline: its locked days (Day 30 and 60)
 * become pending and are generated from the same Day 0 and plan, so nothing already made is paid
 * for again. Safe to repeat: with nothing locked it returns the simulation as it is.
 */
export async function unlockSimulation(userId: string, id: unknown): Promise<UnlockResult> {
  const sim = await findSimulation(userId, id);
  if (!sim) return { error: "not_found" };
  const frames = await db.select().from(simulationFrames).where(eq(simulationFrames.simulationId, sim.id));
  if (!frames.some((f) => f.status === "locked")) return { simulation: sim, queued: false };
  // The free run is still going: its own frames come first.
  if (sim.status !== "completed" && sim.status !== "failed") return { error: "not_finished" };
  if (!(await hasPlus(userId))) return { error: "plus_required" };
  if (await isPaused("simulations")) return { error: "ai_paused" };
  try {
    const [updated] = await db
      .update(simulations)
      .set({ status: "queued", errorCode: null, updatedAt: new Date() })
      .where(and(eq(simulations.id, sim.id), inArray(simulations.status, ["completed", "failed"])))
      .returning();
    if (!updated) return { error: "not_finished" };
    // A failed free run's missing frames are queued along with the unlocked days.
    await db
      .update(simulationFrames)
      .set({ status: "pending", errorCode: null, updatedAt: new Date() })
      .where(and(eq(simulationFrames.simulationId, sim.id), inArray(simulationFrames.status, ["locked", "failed"])));
    return { simulation: updated, queued: true };
  } catch (err) {
    if (isUniqueViolation(err)) return { error: "simulation_in_progress" };
    throw err;
  }
}


/** The simulation's result exists: its Day 90 frame (the end of the timeline) is stored. */
const hasFinalDay = (frames: Pick<SimulationFrame, "day" | "status">[]) => frames.some((f) => f.day === 90 && f.status === "completed");

/**
 * One of the user's simulations that can be saved or get a routine (see SimulationDto.canSave), or
 * null. Days unlocked later may still be generating; they finish on their own.
 */
export async function findSavableSimulation(userId: string, id: unknown) {
  const sim = await findSimulation(userId, id);
  return sim && (await isSavable(sim.id)) ? sim : null;
}

async function isSavable(simulationId: string) {
  const frames = await db
    .select({ day: simulationFrames.day, status: simulationFrames.status })
    .from(simulationFrames)
    .where(eq(simulationFrames.simulationId, simulationId));
  return hasFinalDay(frames);
}

// ---- The pipeline (Inngest run-simulation steps) ------------------------------------------------------

/** Loads what the pipeline needs; null when the simulation is gone or already finished. */
export async function pipelineState(simulationId: string) {
  const [sim] = await db.select().from(simulations).where(eq(simulations.id, simulationId));
  if (!sim || sim.status === "completed") return null;
  const frames = await db.select().from(simulationFrames).where(eq(simulationFrames.simulationId, sim.id));
  return {
    status: sim.status,
    // Simulations planned before Day 0 was personalized keep the face model's photo.
    dayZeroReady: sim.dayZeroImagePath !== null || sim.plan !== null,
    planned: sim.plan !== null,
    pendingDays: toGenerate(frames),
  };
}

/**
 * What the reference photo shows, area by area: read once by the flagship vision model and cached
 * by image path, so every simulation on that face plans against the same features.
 */
export async function ensureInventory(imagePath: string, imageUrl: string): Promise<ReferenceInventory> {
  const [cached] = await db.select().from(referenceInventories).where(eq(referenceInventories.imagePath, imagePath));
  if (cached) return cached.inventory;
  const answer = await structuredResponse({
    name: "reference_inventory",
    instructions: inventoryInstructions(),
    content: [
      { type: "input_text", text: "Catalogue this portrait." },
      { type: "input_image", image_url: imageUrl, detail: "high" },
    ],
    schema: INVENTORY_SCHEMA,
    model: REFERENCE_MODEL,
    effort: "medium",
  });
  const inventory = parseInventory(answer.json);
  if (!inventory) throw new Error("Reference inventory could not be validated");
  await db.insert(referenceInventories).values({ imagePath, inventory, model: answer.model }).onConflictDoNothing();
  return inventory;
}

/** The size the planning step reads Day 0 at (the inventory is cached by path, not by URL). */
const INVENTORY_INPUT = "w-1094,c-at_max,f-jpg,q-92";

/**
 * How Day 0 is read for planning: whole, or (face-only simulations) the face alone, cached under
 * its own key since its boxes are fractions of the crop. `url` builds a URL for a transform.
 */
function inventoryRead(imagePath: string, crop: FaceCrop | null, url: (transform: string) => string) {
  return crop ? { key: faceInventoryKey(imagePath), url: url(faceInputTransform(crop, FACE_VIEW)) } : { key: imagePath, url: url(INVENTORY_INPUT) };
}

/**
 * Reads a personalized face's inventory as soon as the face is made, while the user is still on
 * the product steps: the simulation's planning then finds it cached instead of waiting for the
 * slowest model call of the run. Best effort: planning reads it itself if this didn't.
 */
export async function warmInventory(imagePath: string, referenceImagePath: string) {
  try {
    // Read the way planning will: the face alone when the face was a face-only edit.
    const crop = isPlaced(imagePath) ? await referenceCrop(referenceImagePath) : null;
    const read = inventoryRead(imagePath, crop, (t) => signedOriginalUrl(imagePath, t));
    await ensureInventory(read.key, read.url);
  } catch (err) {
    console.warn("Inventory warm-up failed; planning will read it:", err instanceof Error ? err.message : err);
  }
}

/** A few quick tries: the concrete plan depends on the inventory, so a network blip shouldn't cost it. */
async function withRetries<T>(run: () => Promise<T>, tries = 3): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (err) {
      if (attempt >= tries || (err instanceof ProviderError && !err.retryable)) throw err;
      await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
    }
  }
}

/**
 * Builds the plan from the confirmed profile and the product's relevance (computed now if it
 * wasn't). The day summaries are written alongside the frames (writeSummaries).
 */
export async function planSimulation(simulationId: string) {
  const [sim] = await db.select().from(simulations).where(eq(simulations.id, simulationId));
  if (!sim) throw new Error("Simulation not found");
  if (sim.plan) return;
  await db.update(simulations).set({ status: "planning", updatedAt: new Date() }).where(eq(simulations.id, sim.id));

  const [profile] = await db.select().from(skinProfiles).where(eq(skinProfiles.id, sim.skinProfileId));
  const [scanRow] = await db.select().from(productScans).where(eq(productScans.id, sim.productScanId));
  const locale: Locale = isLocale(sim.locale) ? sim.locale : "en";
  // Without an inventory (the vision call failed) the plan falls back to general instructions.
  // The two are independent model calls (usually both cached already), so they run side by side.
  const dayZero = dayZeroOf(sim);
  // Face-only simulations plan on the face alone, so the frame check's close-ups use the same boxes.
  const read = inventoryRead(dayZero, await simulationCrop(sim, null), (t) => modelUrl(sim, dayZero, t));
  const timing = stopwatch("plan", { simulationId, relevanceCached: scanRow.relevance !== null && scanRow.relevanceProfileId === profile.id });
  const [scan, inventory] = await Promise.all([
    timing.stage("relevance", () => ensureRelevance(scanRow, profile, locale)),
    timing.stage("inventory", async () =>
      // Made from the answers about this product: Day 0 shows just those, so nothing needs reading.
      profile.source === FOCUS_SOURCE && dayZero !== sim.referenceImagePath ? focusInventory(profile.concerns, concernLooks) : withRetries(() => ensureInventory(read.key, read.url)).catch((err) => {
        console.warn("Reference inventory unavailable; planning without it:", err instanceof Error ? err.message : err);
        return null;
      }),
    ),
  ]);
  timing.done();
  const relevance = scan.relevance!;
  const plan = buildSimulationPlan(profile.concerns, relevance, inventory);

  await db
    .update(simulations)
    // The relevance is kept with the plan it shaped (the scan's copy is re-worked out per profile).
    .set({ plan, relevance, status: "generating", updatedAt: new Date() })
    .where(eq(simulations.id, sim.id));
}

/**
 * The day summaries in the simulation's language, written while the frames are made (only the
 * summary screen needs them). Optional: if they fail, the app shows its neutral defaults. Once
 * written they stay (a retry or an unlock doesn't write them again).
 */
export async function writeSummaries(simulationId: string) {
  const [sim] = await db.select().from(simulations).where(eq(simulations.id, simulationId));
  if (!sim?.plan || sim.summaries) return;
  const [profile] = await db.select({ concerns: skinProfiles.concerns, source: skinProfiles.source }).from(skinProfiles).where(eq(skinProfiles.id, sim.skinProfileId));
  if (!profile) return;
  const locale: Locale = isLocale(sim.locale) ? sim.locale : "en";
  if (profile.source === FOCUS_SOURCE) {
    const summaries = focusSummaries(profile.concerns, sim.plan, focusWords(locale), concernNames(locale));
    await db.update(simulations).set({ summaries, updatedAt: new Date() }).where(and(eq(simulations.id, sim.id), isNull(simulations.summaries)));
    return;
  }
  try {
    const answer = await structuredResponse({
      name: "timeline_summaries",
      instructions: summariesInstructions(locale),
      content: [{ type: "input_text", text: summariesInput(profile.concerns, sim.plan) }],
      schema: SUMMARIES_SCHEMA,
    });
    const s = answer.json as Record<string, unknown>;
    if (!["day0", "day30", "day60", "day90"].every((k) => typeof s[k] === "string" && (s[k] as string).trim())) return;
    const summaries = {
      day0: String(s.day0).slice(0, 140),
      day30: String(s.day30).slice(0, 140),
      day60: String(s.day60).slice(0, 140),
      day90: String(s.day90).slice(0, 140),
    };
    await db.update(simulations).set({ summaries, updatedAt: new Date() }).where(and(eq(simulations.id, sim.id), isNull(simulations.summaries)));
  } catch (err) {
    console.warn("Timeline summaries failed; the app shows its defaults:", err instanceof Error ? err.message : err);
  }
}

/**
 * Days whose plan changes nothing (the product had too little support by then): they reuse the
 * untouched Day 0 reference instead of paying for an edit that should return the same photo (a
 * re-render would only add drift). Returns the days it settled.
 */
export async function settleUnchangedDays(simulationId: string, days: GeneratedDay[]) {
  const [sim] = await db.select().from(simulations).where(eq(simulations.id, simulationId));
  if (!sim?.plan) return [];
  const unchanged = days.filter((day) => sim.plan!.days[day].changes.length === 0);
  for (const day of unchanged) {
    await completeFrame(simulationId, day, dayZeroOf(sim), { skipped: "no_planned_change" }, null);
  }
  return unchanged;
}

// ---- The same simulation, already made ----------------------------------------------------------------

/**
 * Another finished simulation of this same marketplace product, on the same model face, with the
 * same answers and the same image settings: it is the same picture, so it is copied instead of paid
 * for again (that is what lets everyone have one free a day). Only for answers about a product
 * (never a skin someone described in their own words) and only on model faces. Null when there is none.
 */
export async function findTwin(simulationId: string): Promise<string | null> {
  const [sim] = await db.select().from(simulations).where(eq(simulations.id, simulationId));
  if (!sim?.catalogProductId || sim.dayZeroImagePath || sim.plan) return null;
  const [[profile], [scan]] = await Promise.all([
    db.select().from(skinProfiles).where(eq(skinProfiles.id, sim.skinProfileId)),
    db.select().from(productScans).where(eq(productScans.id, sim.productScanId)),
  ]);
  if (profile?.source !== FOCUS_SOURCE) return null;
  const locale: Locale = isLocale(sim.locale) ? sim.locale : "en";
  const relevance = (await ensureRelevance(scan, profile, locale)).relevance!;
  const facts = (r: Relevance) => JSON.stringify(r.concerns.map((c) => [c.concern, c.match, c.evidence]));
  const key = faceKey(sim.referenceImagePath, profile.concerns);
  const others = await db
    .select({ id: simulations.id, relevance: simulations.relevance, concerns: skinProfiles.concerns })
    .from(simulations)
    .innerJoin(skinProfiles, eq(skinProfiles.id, simulations.skinProfileId))
    .innerJoin(simulationFrames, and(eq(simulationFrames.simulationId, simulations.id), eq(simulationFrames.day, 90), eq(simulationFrames.status, "completed")))
    .where(
      and(
        ne(simulations.id, sim.id),
        eq(simulations.catalogProductId, sim.catalogProductId),
        eq(simulations.referenceImagePath, sim.referenceImagePath),
        eq(skinProfiles.source, FOCUS_SOURCE),
        eq(simulations.status, "completed"),
        eq(simulations.imageModel, sim.imageModel),
        eq(simulations.imageQuality, sim.imageQuality),
        eq(simulations.imageSize, sim.imageSize),
        // A Day 0 that shows the answers (not the untouched photo), and a result that hit its plan.
        isNotNull(simulations.dayZeroImagePath),
        ne(simulations.dayZeroImagePath, simulations.referenceImagePath),
        ne(simulationFrames.imagePath, simulations.dayZeroImagePath),
        sql`coalesce(${simulationFrames.check}->>'accepted_off_target', 'false') <> 'true'`,
      ),
    )
    .orderBy(desc(simulations.createdAt))
    .limit(30);
  const twin = others.find((other) => other.relevance && facts(other.relevance) === facts(relevance) && faceKey(sim.referenceImagePath, other.concerns) === key);
  return twin?.id ?? null;
}

/** Copies one image into this simulation's own folder, with the edited face kept beside a placed one. */
async function copyInto(sim: Simulation, path: string) {
  const folder = `${userFolder(sim.userId)}/simulations/${sim.id}`;
  const copy = await copyFile(path, folder);
  if (isPlaced(path)) await copyFile(editedFaceOf(path), folder);
  return copy;
}

/** Takes the twin's Day 0. False when it can't be copied: the simulation is then made as usual. */
export async function copyTwinDayZero(simulationId: string, twinId: string): Promise<boolean> {
  const [sim] = await db.select().from(simulations).where(eq(simulations.id, simulationId));
  const [twin] = await db.select().from(simulations).where(eq(simulations.id, twinId));
  if (!sim || !twin?.dayZeroImagePath || sim.dayZeroImagePath) return false;
  try {
    await settleDayZero(sim.id, await copyInto(sim, twin.dayZeroImagePath), { ...(twin.dayZeroCheck ?? {}), copied_from: twin.id });
    return true;
  } catch (err) {
    console.warn("Copying a finished simulation failed; making it:", err instanceof Error ? err.message : err);
    return false;
  }
}

/** Takes one of the twin's days; false when it has none (or can't be copied): the day is then generated. */
export async function copyTwinDay(simulationId: string, twinId: string, day: GeneratedDay): Promise<boolean> {
  const [sim] = await db.select().from(simulations).where(eq(simulations.id, simulationId));
  const [frame] = await db
    .select()
    .from(simulationFrames)
    .where(and(eq(simulationFrames.simulationId, twinId), eq(simulationFrames.day, day), eq(simulationFrames.status, "completed")));
  if (!sim || !frame?.imagePath) return false;
  try {
    await completeFrame(sim.id, day, await copyInto(sim, frame.imagePath), { ...(frame.check ?? {}), copied_from: twinId }, null);
    return true;
  } catch (err) {
    console.warn("Copying a finished day failed; making it:", err instanceof Error ? err.message : err);
    return false;
  }
}

// ---- Personalized Day 0 ---------------------------------------------------------------------------------

/**
 * The user's Day 0 comes from their personalized face (the face photo with the profile's
 * concerns), usually made already while they were on the profile screen. Asks for it if it
 * doesn't exist, and settles Day 0 once it is ready (or failed: then Day 0 is the face photo).
 */
export async function resolveDayZero(simulationId: string): Promise<"settled" | "waiting"> {
  const [sim] = await db.select().from(simulations).where(eq(simulations.id, simulationId));
  if (!sim || sim.dayZeroImagePath) return "settled";
  await db.update(simulations).set({ status: "planning", updatedAt: new Date() }).where(and(eq(simulations.id, sim.id), eq(simulations.status, "queued")));
  const [profile] = await db.select({ concerns: skinProfiles.concerns }).from(skinProfiles).where(eq(skinProfiles.id, sim.skinProfileId));
  if (!profile || profile.concerns.length === 0) {
    await settleDayZero(sim.id, null, { fallback: "no_concerns" });
    return "settled";
  }
  const face = await requestPersonalizedFace(sim.userId, sim.skinProfileId, sim.referenceImagePath, profile.concerns);
  if (face.status === "ready" && face.imagePath) {
    await settleDayZero(sim.id, face.imagePath, { ...(face.check ?? {}), personalizedFaceId: face.id });
    return "settled";
  }
  if (face.status === "failed") {
    await settleDayZero(sim.id, null, { fallback: face.errorCode ?? "failed", personalizedFaceId: face.id });
    return "settled";
  }
  return "waiting";
}

/** Records Day 0 once: the chosen edit, or (null) the face model's own photo. */
export async function settleDayZero(simulationId: string, imagePath: string | null, check: Record<string, unknown>) {
  const [sim] = await db.select({ reference: simulations.referenceImagePath }).from(simulations).where(eq(simulations.id, simulationId));
  if (!sim) return;
  await db
    .update(simulations)
    .set({ dayZeroImagePath: imagePath ?? sim.reference, dayZeroCheck: check, updatedAt: new Date() })
    .where(and(eq(simulations.id, simulationId), isNull(simulations.dayZeroImagePath)));
}

export type AttemptOutcome =
  | { ok: true; imagePath: string; usage: Usage }
  | { ok: false; code: string };

/**
 * One paid generation of one frame: edits the user's Day 0 image (never a previous frame) with that
 * day's plan and stores the result as a new private file. Transient provider errors are thrown so
 * Inngest retries the step; permanent ones (refusals, the attempt budget) are returned.
 */
export async function generateFrameAttempt(
  simulationId: string,
  day: GeneratedDay,
  attempt: number,
  correction: Correction | null,
): Promise<AttemptOutcome> {
  const [sim] = await db.select().from(simulations).where(eq(simulations.id, simulationId));
  if (!sim?.plan) return { ok: false, code: "not_planned" };

  // Count the attempt before paying for it, so retries of this step stay within the budget.
  const [frame] = await db
    .update(simulationFrames)
    .set({ status: "generating", attempts: sql`${simulationFrames.attempts} + 1`, updatedAt: new Date() })
    .where(
      and(
        eq(simulationFrames.simulationId, simulationId),
        eq(simulationFrames.day, day),
        ne(simulationFrames.status, "completed"),
        sql`${simulationFrames.attempts} < ${MAX_FRAME_ATTEMPTS}`,
      ),
    )
    .returning();
  if (!frame) return { ok: false, code: "attempt_limit" };

  const plan: SimulationPlan = sim.plan;
  // Day 30 and 60 follow the finished Day 90 (the end of the timeline) when it exists.
  const finalPath = day === 90 ? null : await finalDayImage(sim);
  const crop = await simulationCrop(sim, finalPath);
  const size = crop ? FACE_CROP_SIZE : sim.imageSize;
  const quality = crop ? FACE_CROP_QUALITY : sim.imageQuality;
  const timing = stopwatch("frame_attempt", { simulationId, day, attempt, correction, model: sim.imageModel, quality, size, faceOnly: !!crop });
  try {
    const [reference, final] = await timing.stage("reference", () =>
      Promise.all([
        downloadImage(editInputUrl(sim, dayZeroOf(sim), crop)),
        finalPath ? downloadImage(editInputUrl(sim, finalPath, crop)) : Promise.resolve(null),
      ]),
    );
    const request = {
      image: reference,
      guides: final ? [final] : [],
      prompt: editPrompt(plan.days[day], plan.conservative, correction, final !== null, shareOfFinal(plan.days[day], plan.days[90]), !!crop),
    };
    const result = await timing.stage("generate", () => editImage({ ...request, task: "timeline_frame", model: sim.imageModel, quality, size }).catch((err) => {
      // A Plus model that turns the request down (a parameter it doesn't take, a renamed model)
      // must not fail the frame: the free settings are known to work, at the same size.
      const fallback = IMAGE_TIERS.free;
      if (!(err instanceof ProviderError && err.code === "rejected") || sim.imageModel === fallback.model) throw err;
      console.warn(`Image model ${sim.imageModel} rejected the edit; using ${fallback.model}:`, err.message);
      return editImage({ ...request, ...fallback, quality, size });
    }));
    // A new file per attempt: nothing is ever overwritten, least of all the reference.
    const name = `${userFolder(sim.userId)}/simulations/${sim.id}/day-${day}-a${frame.attempts}-${attempt}`;
    const path = await timing.stage("store", () =>
      crop ? placeFace(sim.referenceImagePath, crop, result.imageBase64, name) : uploadPrivateFile(`${name}.png`, result.imageBase64),
    );
    timing.done({ ok: true });
    return { ok: true, imagePath: path, usage: result.usage };
  } catch (err) {
    timing.done({ ok: false, error: err instanceof ProviderError ? err.code : "error" });
    if (err instanceof ProviderError && !err.retryable) return { ok: false, code: `provider_${err.code}` };
    throw err;
  }
}

/**
 * The face model's crop when this simulation's frames are face-only edits (see face-crop): only
 * while every image they're cut from has the face model photo's geometry (the photo itself, or a
 * face put back into it), so a timeline never mixes the two kinds.
 */
async function simulationCrop(sim: Simulation, finalPath: string | null) {
  if (!FACE_CROP || !hasFaceGeometry(sim) || (finalPath && !isPlaced(finalPath))) return null;
  const [face] = await db.select({ framing: faceModels.framing }).from(faceModels).where(eq(faceModels.id, sim.faceModelId));
  return parseFaceCrop(face?.framing);
}

/** Day 0 is the face model's photo, or a face put back into it, so the crop's box holds on it. */
const hasFaceGeometry = (sim: Simulation) => dayZeroOf(sim) === sim.referenceImagePath || isPlaced(dayZeroOf(sim));

/**
 * Where an edit's input comes from: the whole image; or the face alone, cut from the face model's
 * photo, or (Day 0 and Day 90 made face-only) taken from the edited face a placed image was made
 * from, lossless and at the edit's own size, never from the placed JPEG.
 */
function editInputUrl(sim: Simulation, path: string, crop: FaceCrop | null) {
  if (!crop) return modelUrl(sim, path, EDIT_INPUT);
  if (path === sim.referenceImagePath) return modelUrl(sim, path, faceInputTransform(crop));
  return signedOriginalUrl(editedFaceOf(path), editedFaceInputTransform(crop));
}

// Blending decodes two full PNGs pixel by pixel: hundreds of CPU-ms, while EAS Hosting's free plan
// allows a request 10. Off unless FRAME_BLEND is set (a server with CPU to spare); the days are then
// generated from Day 0 and Day 90 instead (paid, held to their step by the frame check).
const FRAME_BLEND = /^(1|true|on)$/i.test(process.env.FRAME_BLEND ?? "");

/**
 * Day 30 or 60 as a step between Day 0 and the finished Day 90 (see frame-blend), at the day's
 * planned share of Day 90's change: unpaid and at once, and always between the two. Not blended
 * ("generate") when there is no generated Day 90 yet, or the two photos don't line up; the day is
 * then generated as before.
 */
export async function blendFrame(simulationId: string, day: Exclude<GeneratedDay, 90>): Promise<"blended" | "generate"> {
  if (!FRAME_BLEND) return "generate";
  const [sim] = await db.select().from(simulations).where(eq(simulations.id, simulationId));
  if (!sim?.plan) return "generate";
  const finalPath = await finalDayImage(sim);
  if (!finalPath) return "generate";
  const timing = stopwatch("frame_blend", { simulationId, day });
  try {
    const [from, to] = await timing.stage("reference", () =>
      Promise.all([downloadImage(modelUrl(sim, dayZeroOf(sim), EDIT_INPUT)), downloadImage(signedOriginalUrl(finalPath, EDIT_INPUT))]),
    );
    const [dayZero, final] = [decodePng(from), decodePng(to)];
    const shift = alignment(dayZero, final);
    if (!shift.aligned) {
      timing.done({ blended: false, dx: shift.dx, dy: shift.dy });
      return "generate";
    }
    const weight = shareOfFinal(sim.plan.days[day], sim.plan.days[90]) ?? day / 90;
    const image = blendPng(dayZero, final, weight, shift.dx, shift.dy);
    const path = await timing.stage("store", () => uploadPrivateFile(`${userFolder(sim.userId)}/simulations/${sim.id}/day-${day}-blend.png`, image));
    const measured = await finalDayMeasure(sim.id);
    await completeFrame(
      simulationId,
      day,
      path,
      {
        blended: { weight: Math.round(weight * 100) / 100, dx: shift.dx, dy: shift.dy },
        // By construction: the day's share of what Day 90 showed.
        ...(measured && { change: { planned: Math.round(measured.planned * weight * 100) / 100, observed: Math.round(measured.observed * weight * 100) / 100, verdict: "ok" } }),
      },
      null,
    );
    timing.done({ blended: true, weight: Math.round(weight * 100) / 100, dx: shift.dx, dy: shift.dy });
    return "blended";
  } catch (err) {
    // Not a PNG, a download that failed…: generating the day still works.
    console.warn(`Blending Day ${day} failed; generating it:`, err instanceof Error ? err.message : err);
    timing.done({ blended: false, error: "error" });
    return "generate";
  }
}

/** The timeline's generated Day 90 image (a real edit, not Day 0 reused), or null. */
async function finalDayImage(sim: Simulation) {
  const [frame] = await db
    .select({ status: simulationFrames.status, imagePath: simulationFrames.imagePath })
    .from(simulationFrames)
    .where(and(eq(simulationFrames.simulationId, sim.id), eq(simulationFrames.day, 90)));
  const path = frame?.status === "completed" ? frame.imagePath : null;
  return path && path !== dayZeroOf(sim) ? path : null;
}

/** How much Day 90 was planned to fade and did fade from Day 0, as its own check measured it; null when unmeasured. */
async function finalDayMeasure(simulationId: string): Promise<FinalMeasure | null> {
  const [frame] = await db
    .select({ check: simulationFrames.check })
    .from(simulationFrames)
    .where(and(eq(simulationFrames.simulationId, simulationId), eq(simulationFrames.day, 90), eq(simulationFrames.status, "completed")));
  const change = frame?.check?.change as { observed?: unknown; planned?: unknown } | undefined;
  return typeof change?.observed === "number" && typeof change.planned === "number" ? { planned: change.planned, observed: change.observed } : null;
}

export type FrameVerdict = {
  identityOk: boolean;
  verdict: "ok" | "too_little" | "too_much" | "unmeasured";
  deviation: number;
  improved: boolean;
  check: Record<string, unknown>;
};

/**
 * Compares a generated frame with Day 0: identity (same person, framing, tone), and how much each
 * planned feature actually faded against the plan. If the check itself can't run, the frame is
 * kept: a validator outage shouldn't throw away a paid image.
 */
export async function checkFrame(simulationId: string, day: GeneratedDay, imagePath: string): Promise<FrameVerdict> {
  const unmeasured = (reason: string): FrameVerdict => ({ identityOk: true, verdict: "unmeasured", deviation: 0, improved: true, check: { skipped: reason } });
  const [sim] = await db.select().from(simulations).where(eq(simulations.id, simulationId));
  if (!sim?.plan) return unmeasured("not_planned");
  const dayPlan = sim.plan.days[day];
  try {
    const [face] = await db.select({ framing: faceModels.framing }).from(faceModels).where(eq(faceModels.id, sim.faceModelId));
    const dayZero = dayZeroOf(sim);
    // The face model's photo, and a face put back into it, have its measured size; a whole
    // generated image has the generated size.
    const framing = parseFaceFraming(face?.framing);
    const sizeFor = (path: string) =>
      path === sim.referenceImagePath || isPlaced(path) ? framing && { w: framing.width, h: framing.height } : sizeOf(sim.imageSize);
    // A face-only frame is checked on the face alone (as it was planned, see planSimulation): both
    // images cut the same way, and the close-ups cut from that crop, where the boxes were measured.
    const crop = FACE_CROP && hasFaceGeometry(sim) && isPlaced(imagePath) ? parseFaceCrop(face?.framing) : null;
    const view = crop ? faceInputTransform(crop, FACE_VIEW) : "w-1024,f-jpg,q-90";
    const sized = (url: (t: string) => string, path: string): Sized =>
      crop ? { url: (t) => url(`${faceBox(crop)}:${t}`), size: { w: crop.width, h: crop.height } } : { url, size: sizeFor(path) };
    const conservative = sim.plan.conservative;
    const timing = stopwatch("frame_check", { simulationId, day, faceOnly: !!crop });
    const answer = await timing.stage("check", () => structuredResponse({
      name: "frame_check",
      instructions: frameCheckInstructions(),
      content: [
        { type: "input_text", text: frameCheckInput(dayPlan, finishFor(dayPlan, conservative)) },
        // Both at the same size and detail, so the two are rated on the same scale.
        { type: "input_image", image_url: modelUrl(sim, dayZero, view), detail: "high" },
        { type: "input_image", image_url: signedOriginalUrl(imagePath, view), detail: "high" },
        ...targetCrops(
          dayPlan,
          sized((t) => modelUrl(sim, dayZero, t), dayZero),
          sized((t) => signedOriginalUrl(imagePath, t), imagePath),
        ),
      ],
      schema: FRAME_CHECK_SCHEMA,
    }));
    timing.done();
    const check = parseFrameCheck(answer.json);
    if (!check) return unmeasured("invalid_answer");
    // A middle day may not look further along than Day 90.
    const change = day === 90 ? evaluateChange(dayPlan, check) : holdToFinal(evaluateChange(dayPlan, check), await finalDayMeasure(sim.id));
    return {
      identityOk: identityHolds(check),
      verdict: change.verdict,
      deviation: change.deviation,
      // Something was planned to fade: the frame must show at least some of it gone.
      improved: change.planned === 0 || change.observed > 0,
      check: { ...check, change, model: answer.model } as Record<string, unknown>,
    };
  } catch (err) {
    console.warn("Frame check unavailable; keeping the frame:", err instanceof Error ? err.message : err);
    return unmeasured("unavailable");
  }
}

// Zoomed pairs per target: small spots and papules are below what a full-face image resolves.
const MAX_CROPPED_TARGETS = 6;

/**
 * Before/after close-ups of each planned target with a known box: the same region cut from the
 * reference and from the generated frame (each at its own pixel size), resized alike.
 */
type Sized = { url: (transform: string) => string; size: { w: number; h: number } | null };

const sizeOf = (size: string) => {
  const [w, h] = size.split("x").map(Number);
  return w && h ? { w, h } : null;
};

function targetCrops(plan: SimulationPlan["days"][GeneratedDay], before: Sized, after: Sized): InputContent[] {
  const [bs, as] = [before.size, after.size];
  if (!bs || !as) return [];
  const extract = (c: { x: number; y: number; w: number; h: number }) => `cm-extract,x-${c.x},y-${c.y},w-${c.w},h-${c.h}:w-512,f-jpg,q-90`;
  return plan.changes
    .flatMap((change) => change.targets)
    .filter((t) => t.box)
    .slice(0, MAX_CROPPED_TARGETS)
    .flatMap((t): InputContent[] => [
      { type: "input_text", text: `Target ${t.featureId}: image 1 close-up, then image 2 close-up.` },
      { type: "input_image", image_url: before.url(extract(cropOf(t.box!, bs.w, bs.h))), detail: "high" },
      { type: "input_image", image_url: after.url(extract(cropOf(t.box!, as.w, as.h))), detail: "high" },
    ]);
}

export async function completeFrame(simulationId: string, day: GeneratedDay, imagePath: string, check: Record<string, unknown>, usage: Usage) {
  const [frame] = await db
    .update(simulationFrames)
    .set({ status: "completed", imagePath, check, usage: (usage ?? {}) as Record<string, unknown>, errorCode: null, updatedAt: new Date() })
    .where(and(eq(simulationFrames.simulationId, simulationId), eq(simulationFrames.day, day)))
    .returning({ attempts: simulationFrames.attempts });
  await logSinceCreated(simulationId, `frame_${day}_ready`, { attempts: frame?.attempts, offTarget: check.accepted_off_target === true });
}

/** How long the user has waited for a milestone: from the simulation's creation (queue included). */
async function logSinceCreated(simulationId: string, task: string, extra: Parameters<typeof logTiming>[1] = {}) {
  const [sim] = await db.select({ createdAt: simulations.createdAt, imageModel: simulations.imageModel }).from(simulations).where(eq(simulations.id, simulationId));
  if (!sim) return;
  logTiming(task, { simulationId, model: sim.imageModel, ...extra, sinceCreatedMs: Date.now() - sim.createdAt.getTime() });
}

export async function failFrame(simulationId: string, day: GeneratedDay, errorCode: string, check?: Record<string, unknown>) {
  await db
    .update(simulationFrames)
    .set({ status: "failed", errorCode, ...(check && { check }), updatedAt: new Date() })
    .where(
      and(eq(simulationFrames.simulationId, simulationId), eq(simulationFrames.day, day), inArray(simulationFrames.status, ["pending", "generating"])),
    );
}

/** Completed when every frame that isn't locked exists; otherwise failed, keeping every finished frame. */
export async function finalizeSimulation(simulationId: string) {
  const frames = await db.select().from(simulationFrames).where(eq(simulationFrames.simulationId, simulationId));
  const done = toGenerate(frames).length === 0;
  await db
    .update(simulations)
    .set({
      ...(done
        ? { status: "completed" as const, completedAt: new Date(), errorCode: null }
        : { status: "failed" as const, errorCode: "frames_incomplete" }),
      ...(hasFinalDay(frames) && { savedAt: savedNow }),
      updatedAt: new Date(),
    })
    .where(eq(simulations.id, simulationId));
  await logSinceCreated(simulationId, "simulation_total", { status: done ? "completed" : "failed" });
  await trackSimulationEnd(simulationId, done ? "simulation_completed" : "simulation_failed", done ? null : "frames_incomplete");
  return done ? "completed" : "failed";
}

/** Every simulation is kept in History once its result (Day 90) exists; the first save time stays. */
const savedNow = sql`coalesce(${simulations.savedAt}, now())`;

/** The run itself failed (e.g. planning kept failing): stop, keeping any finished frames. */
export async function failSimulation(simulationId: string, errorCode: string) {
  await db
    .update(simulationFrames)
    .set({ status: "failed", errorCode, updatedAt: new Date() })
    .where(and(eq(simulationFrames.simulationId, simulationId), inArray(simulationFrames.status, ["pending", "generating"])));
  // A run that failed after its Day 90 was made still has a result: it goes to History too.
  const [final] = await db
    .select({ day: simulationFrames.day })
    .from(simulationFrames)
    .where(and(eq(simulationFrames.simulationId, simulationId), eq(simulationFrames.day, 90), eq(simulationFrames.status, "completed")));
  await db
    .update(simulations)
    .set({ status: "failed", errorCode, ...(final && { savedAt: savedNow }), updatedAt: new Date() })
    .where(and(eq(simulations.id, simulationId), ne(simulations.status, "completed")));
  await trackSimulationEnd(simulationId, "simulation_failed", errorCode);
}

/** A simulation's outcome, once each (a retried run that then completes adds its completion). */
async function trackSimulationEnd(simulationId: string, name: "simulation_completed" | "simulation_failed", errorCode: string | null) {
  const [sim] = await db
    .select({ userId: simulations.userId, usedFreeCredit: simulations.usedFreeCredit })
    .from(simulations)
    .where(eq(simulations.id, simulationId));
  if (!sim) return;
  const props = { tier: sim.usedFreeCredit ? "free" : "plus", ...(errorCode && { error: errorCode }) };
  await trackEvent(sim.userId, name, props, `${name}:${simulationId}`);
}
