// Server-only: import from API routes and Inngest functions, never from app screens.
import { and, desc, eq, isNotNull, isNull, ne } from "drizzle-orm";

import { db } from "@/db";
import { simulations, skinProfiles, users, type SkinProfileRow } from "@/db/schema";
import { isUuid } from "@/lib/routine-schedule";
import { isSkinConcern, SKIN_CONCERNS, type SkinConcern } from "@/lib/skin-concerns";
import {
  applyProfileEdit,
  chipsProfile,
  parseProfileConcerns,
  type ProfileConcern,
  type ProfileEdit,
} from "@/lib/skin-profile";
import { FOCUS_SOURCE, type FocusAnswers, focusProfile, type SimulationFocus } from "@/lib/simulation-focus";
import { hasPlus } from "@/lib/server/entitlements";
import { trackEvent } from "@/lib/server/events";
import { structuredResponse } from "@/lib/server/openai";
import { personalizedFaceDto, personalizedFaceForProfile, type PersonalizedFaceDto } from "@/lib/server/personalized-faces";
import { stopwatch } from "@/lib/server/timing";
import { paidRead } from "@/lib/server/usage-limits";
import { type Locale, SKIN_PROFILE_SCHEMA, skinProfileInput, skinProfileInstructions } from "@/lib/server/simulation-prompts";

const MAX_DESCRIPTION = 500;

/** Their own skin, as they described it: not the answers about one product (saveFocusProfile). */
export const described = ne(skinProfiles.source, FOCUS_SOURCE);

export type SkinProfileDto = {
  id: string;
  faceModelId: string | null;
  description: string;
  selectedConcerns: SkinConcern[];
  concerns: ProfileConcern[];
  confirmed: boolean;
  /** Edits are refused once a simulation was built on the profile. */
  locked: boolean;
  createdAt: string;
  /** The profile shown on the account's face model; null when the account has no face. */
  face: PersonalizedFaceDto | null;
};

// Wide enough for the full-width portrait on any phone (served at most at its own size).
const FACE_WIDTH = 1290;

/** The profile, with its personalized face (asked for in the background the first time). */
async function toDto(userId: string, row: SkinProfileRow, locked: boolean, options: { edited?: boolean } = {}): Promise<SkinProfileDto> {
  const personalized = await personalizedFaceForProfile(userId, row, { settle: options.edited }).catch((err) => {
    console.error("Personalized face unavailable:", err instanceof Error ? err.message : err);
    return null;
  });
  return {
    id: row.id,
    faceModelId: row.faceModelId,
    description: row.rawDescription,
    selectedConcerns: row.selectedConcerns.filter(isSkinConcern),
    concerns: row.concerns,
    confirmed: row.confirmedAt !== null,
    locked,
    createdAt: row.createdAt.toISOString(),
    face: personalized ? personalizedFaceDto(personalized.reference, personalized.face, FACE_WIDTH) : null,
  };
}

/** Validated input of "Continue" on the describe-skin screen. */
export function parseDescribeRequest(body: Record<string, unknown> | null) {
  if (!body) return null;
  const description = typeof body.description === "string" ? body.description.trim().slice(0, MAX_DESCRIPTION) : "";
  const chips = Array.isArray(body.concerns)
    ? [...new Set(body.concerns.filter((c): c is (typeof SKIN_CONCERNS)[number] => (SKIN_CONCERNS as readonly unknown[]).includes(c)))]
    : [];
  if (!description && chips.length === 0) return null;
  return { description, chips };
}

type CreateResult =
  | { profile: SkinProfileDto }
  | { error: "no_concerns_found" | "account_not_ready" }
  // Too many readings in 24 hours (when the next one frees up), or readings are paused.
  | { error: "read_limit" | "ai_paused"; nextAt: string | null };

/**
 * Reads the description (and chips) into a profile. Without a description, the chips alone make the
 * profile (no model call). Sending the same input again returns the same unconfirmed profile instead
 * of paying for another reading. Without Plus (the free simulation) there is one description: once a
 * profile exists, it is returned whatever is sent, so the free flow can't be replayed for new paid
 * readings and faces.
 */
export async function createSkinProfile(
  userId: string,
  input: { description: string; chips: SkinConcern[]; locale: Locale },
): Promise<CreateResult> {
  const [user] = await db
    .select({ faceModelId: users.faceModelId })
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)));
  if (!user) return { error: "account_not_ready" };

  if (!(await hasPlus(userId))) {
    const [existing] = await db.select().from(skinProfiles).where(and(eq(skinProfiles.userId, userId), described)).orderBy(desc(skinProfiles.createdAt)).limit(1);
    if (existing) return { profile: await toDto(userId, existing, await isLocked(existing.id)) };
  }

  const sortedChips = [...input.chips].sort();
  const [latest] = await db
    .select()
    .from(skinProfiles)
    .where(and(eq(skinProfiles.userId, userId), described, isNull(skinProfiles.confirmedAt)))
    .orderBy(desc(skinProfiles.createdAt))
    .limit(1);
  if (
    latest &&
    latest.rawDescription === input.description &&
    latest.locale === input.locale &&
    latest.faceModelId === user.faceModelId &&
    JSON.stringify([...latest.selectedConcerns].sort()) === JSON.stringify(sortedChips)
  ) {
    return { profile: await toDto(userId, latest, false) };
  }

  let concerns: ProfileConcern[] | null;
  let model: string | null = null;
  if (input.description) {
    const timing = stopwatch("skin_profile_read", { userId, chips: input.chips.length });
    const read = await paidRead(userId, "skin", () =>
      timing.stage("analyze", () => structuredResponse({
        name: "skin_profile",
        instructions: skinProfileInstructions(),
        content: [{ type: "input_text", text: skinProfileInput(input.description, input.chips) }],
        schema: SKIN_PROFILE_SCHEMA,
      })),
    );
    if ("blocked" in read) return { error: read.blocked, nextAt: read.nextAt ?? null };
    const answer = read.value;
    timing.done();
    model = answer.model;
    const parsed = parseProfileConcerns((answer.json as { concerns?: unknown }).concerns);
    // Chips the reading missed still count: the user picked them.
    const missing = input.chips.filter((chip) => !parsed?.some((c) => c.concern === chip));
    concerns = parsed || missing.length > 0 ? [...(parsed ?? []), ...chipsProfile(missing)].slice(0, 6) : null;
  } else {
    concerns = chipsProfile(input.chips);
  }
  if (!concerns || concerns.length === 0) return { error: "no_concerns_found" };

  const [row] = await db
    .insert(skinProfiles)
    .values({
      userId,
      faceModelId: user.faceModelId,
      rawDescription: input.description,
      selectedConcerns: sortedChips,
      locale: input.locale,
      concerns,
      source: input.description ? "ai" : "chips",
      model,
    })
    .returning();
  await trackEvent(userId, "skin_described", { source: row.source, concerns: concerns.length, locale: input.locale }, `skin_described:${row.id}`);
  return { profile: await toDto(userId, row, false) };
}

/**
 * The answers about one product ("dark circles: strong"), as the skin its simulation starts from
 * (PLAN.md 7.15). No model reads anything. The same answers on the same face are the same row, so
 * trying another product about the same thing starts from the same Day 0. Null: they have none of it.
 */
export async function saveFocusProfile(userId: string, focus: SimulationFocus, answers: FocusAnswers, locale: Locale): Promise<SkinProfileRow | "account_not_ready" | null> {
  const concerns = focusProfile(focus, answers);
  if (concerns.length === 0) return null;
  const [user] = await db.select({ faceModelId: users.faceModelId }).from(users).where(and(eq(users.id, userId), isNull(users.deletedAt)));
  if (!user) return "account_not_ready";
  const earlier = await db.select().from(skinProfiles).where(and(eq(skinProfiles.userId, userId), eq(skinProfiles.source, FOCUS_SOURCE))).orderBy(desc(skinProfiles.createdAt)).limit(20);
  const key = JSON.stringify(concerns.map((c) => [c.concern, c.severity, c.areas]));
  const same = earlier.find((row) => row.faceModelId === user.faceModelId && JSON.stringify(row.concerns.map((c) => [c.concern, c.severity, c.areas])) === key);
  if (same) return same;
  const [row] = await db
    .insert(skinProfiles)
    .values({ userId, faceModelId: user.faceModelId, selectedConcerns: concerns.map((c) => c.concern), locale, concerns, source: FOCUS_SOURCE, confirmedAt: new Date() })
    .returning();
  return row;
}

/** One of the user's profiles, or null when it doesn't exist or belongs to someone else. */
export async function findSkinProfile(userId: string, id: unknown) {
  if (!isUuid(id)) return null;
  const [row] = await db.select().from(skinProfiles).where(and(eq(skinProfiles.id, id), eq(skinProfiles.userId, userId)));
  return row ?? null;
}

async function isLocked(profileId: string) {
  const [used] = await db.select({ id: simulations.id }).from(simulations).where(eq(simulations.skinProfileId, profileId)).limit(1);
  return !!used;
}

export async function getSkinProfile(userId: string, id: unknown) {
  const row = await findSkinProfile(userId, id);
  return row ? await toDto(userId, row, await isLocked(row.id)) : null;
}

/**
 * The user's latest confirmed profile: new simulations from the Scan tab start from it. With
 * `includeUnconfirmed`, the latest profile at all (the free flow resumes from it after a relaunch).
 */
export async function latestConfirmedProfile(userId: string, includeUnconfirmed = false) {
  const [row] = await db
    .select()
    .from(skinProfiles)
    .where(and(eq(skinProfiles.userId, userId), described, includeUnconfirmed ? undefined : isNotNull(skinProfiles.confirmedAt)))
    .orderBy(desc(includeUnconfirmed ? skinProfiles.createdAt : skinProfiles.confirmedAt))
    .limit(1);
  return row ? await toDto(userId, row, await isLocked(row.id)) : null;
}

type EditResult = { profile: SkinProfileDto } | { error: "not_found" | "locked" | "invalid_edit" | "plus_required" };

/**
 * Changes one concern's severity or removes it, until a simulation uses the profile. Plus only:
 * each change makes a new paid face, so the free simulation shows the profile as read.
 */
export async function editSkinProfile(userId: string, id: unknown, edit: ProfileEdit): Promise<EditResult> {
  const row = await findSkinProfile(userId, id);
  if (!row) return { error: "not_found" };
  if (!(await hasPlus(userId))) return { error: "plus_required" };
  if (await isLocked(row.id)) return { error: "locked" };
  const concerns = applyProfileEdit(row.concerns, edit);
  if (!concerns) return { error: "invalid_edit" };
  const [updated] = await db
    .update(skinProfiles)
    .set({ concerns, updatedAt: new Date() })
    .where(and(eq(skinProfiles.id, row.id), eq(skinProfiles.userId, userId)))
    .returning();
  // An edit: the face for it waits a moment in case another edit follows right away.
  return { profile: await toDto(userId, updated, false, { edited: true }) };
}

/** "Scan a product": the user accepts the profile. Idempotent. */
export async function confirmSkinProfile(userId: string, id: unknown) {
  const row = await findSkinProfile(userId, id);
  if (!row) return null;
  if (row.confirmedAt) return await toDto(userId, row, await isLocked(row.id));
  const [updated] = await db
    .update(skinProfiles)
    .set({ confirmedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(skinProfiles.id, row.id), eq(skinProfiles.userId, userId)))
    .returning();
  return await toDto(userId, updated, false);
}
