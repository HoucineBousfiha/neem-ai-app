import { File, Paths } from "expo-file-system";

import { PROFILE_CONCERNS, type SkinConcern } from "@/lib/skin-concerns";

// Where the user is in the free simulation, kept on the device so closing the app (or the system
// ending it) never loses their place: the step they were on, with its ids, and what they had
// entered so far. One small file per account, written synchronously like the preferences.
//
// The server stays the source of truth for everything it holds (profiles, scans, simulations):
// the checkpoint only says which screen to reopen, and carries what exists only on the device
// (text being typed, the product photo, an analysis request in flight).

/** The free flow's steps after the first (choose your model, which is where every launch lands). */
export const CHECKPOINT_STEPS = [
  "describe-skin",
  "skin-profile",
  "scan-product",
  "product-analysis",
  "relevance",
  "preparing",
  "simulation",
  "timeline-summary",
  "routine-setup",
] as const;
export type CheckpointStep = (typeof CHECKPOINT_STEPS)[number];

/** The ids a step's route carries (every free-flow screen reopens from these). */
const PARAM_KEYS = ["profileId", "scanId", "simulationId"] as const;
export type CheckpointParams = Partial<Record<(typeof PARAM_KEYS)[number], string>>;

export type CheckpointPhoto = { uri: string; width: number; height: number; source: "camera" | "library" };

export type CheckpointDraft = {
  description: string;
  concerns: SkinConcern[];
  /** The profile read from this description and these chips. */
  profile: { id: string; inputKey: string } | null;
  productPhoto: CheckpointPhoto | null;
  /** The analysis request for the photo (same id on resume, so it is never read twice). */
  scan: { photoUri: string; requestId: string; scanId: string | null } | null;
  /** Simulate on a listing: the marketplace product instead of a photo (its scan once made). */
  listing?: { slug: string; requestId: string; scanId: string | null } | null;
};

export type Checkpoint = {
  step: CheckpointStep | null;
  params: CheckpointParams;
  draft: CheckpointDraft | null;
};

const VERSION = 1;
const EMPTY: Checkpoint = { step: null, params: {}, draft: null };

// Created on first use, not at import: the API routes load this module on the server, where
// expo-file-system isn't available.
const files = new Map<string, File>();
const fileFor = (userId: string) => {
  let file = files.get(userId);
  if (!file) {
    // Clerk ids are [A-Za-z0-9_]; anything else is dropped so the name is always a plain file.
    file = new File(Paths.document, `free-flow-${userId.replace(/[^A-Za-z0-9_-]/g, "")}.json`);
    files.set(userId, file);
  }
  return file;
};

const isString = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const isConcern = (v: unknown): v is SkinConcern => (PROFILE_CONCERNS as readonly unknown[]).includes(v);

/** Everything read back is checked: a file from an older build, or a damaged one, reads as empty. */
function parse(raw: unknown): Checkpoint {
  if (typeof raw !== "object" || raw === null) return EMPTY;
  const c = raw as Record<string, unknown>;
  if (c.version !== VERSION) return EMPTY;
  const step = (CHECKPOINT_STEPS as readonly unknown[]).includes(c.step) ? (c.step as CheckpointStep) : null;
  const rawParams = (typeof c.params === "object" && c.params) || {};
  const params: CheckpointParams = {};
  for (const key of PARAM_KEYS) {
    const value = (rawParams as Record<string, unknown>)[key];
    if (isString(value)) params[key] = value;
  }
  return { step, params, draft: parseDraft(c.draft) };
}

function parseDraft(raw: unknown): CheckpointDraft | null {
  if (typeof raw !== "object" || raw === null) return null;
  const d = raw as Record<string, unknown>;
  const profile = d.profile as Record<string, unknown> | null;
  const photo = d.productPhoto as Record<string, unknown> | null;
  const scan = d.scan as Record<string, unknown> | null;
  const listing = d.listing as Record<string, unknown> | null | undefined;
  return {
    description: typeof d.description === "string" ? d.description.slice(0, 1000) : "",
    concerns: Array.isArray(d.concerns) ? [...new Set(d.concerns.filter(isConcern))] : [],
    profile: profile && isString(profile.id) && isString(profile.inputKey) ? { id: profile.id, inputKey: profile.inputKey } : null,
    productPhoto:
      photo && isString(photo.uri) && typeof photo.width === "number" && typeof photo.height === "number"
        ? { uri: photo.uri, width: photo.width, height: photo.height, source: photo.source === "library" ? "library" : "camera" }
        : null,
    scan:
      scan && isString(scan.photoUri) && isString(scan.requestId)
        ? { photoUri: scan.photoUri, requestId: scan.requestId, scanId: isString(scan.scanId) ? scan.scanId : null }
        : null,
    listing:
      listing && isString(listing.slug) && isString(listing.requestId)
        ? { slug: listing.slug, requestId: listing.requestId, scanId: isString(listing.scanId) ? listing.scanId : null }
        : null,
  };
}

export function readCheckpoint(userId: string): Checkpoint {
  try {
    const file = fileFor(userId);
    return file.exists ? parse(JSON.parse(file.textSync())) : EMPTY;
  } catch {
    return EMPTY;
  }
}

/** Merges into the account's checkpoint. Never throws: losing a checkpoint only costs a few taps. */
export function writeCheckpoint(userId: string, patch: Partial<Checkpoint>) {
  try {
    const next = { ...readCheckpoint(userId), ...patch, version: VERSION };
    const file = fileFor(userId);
    if (!file.exists) file.create();
    file.write(JSON.stringify(next));
  } catch (err) {
    console.warn("Saving the free simulation's place failed:", err);
  }
}

/** The free simulation is over (recorded on the server): nothing to come back to. */
export function clearCheckpoint(userId: string) {
  try {
    const file = fileFor(userId);
    if (file.exists) file.delete();
  } catch (err) {
    console.warn("Clearing the free simulation's place failed:", err);
  }
}

/** A photo from an earlier launch may have been cleared from the cache by the system. */
export function photoStillThere(uri: string) {
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}
