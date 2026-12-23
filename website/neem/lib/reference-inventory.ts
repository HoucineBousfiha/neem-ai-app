// Copied from src/lib/reference-inventory.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Shared by the app and the server: no app-only imports (the server's tests run it in plain Node).
//
// What is visible on a face model's reference photo, area by area: "left cheek: about 8 small red
// papules". Read once per reference image by a vision model and cached, so the simulation plan can
// ask for concrete edits ("fade 3 of the 8 papules on the left cheek") instead of percentages,
// which image models ignore, and the frame check can measure exactly those features.
import { FACIAL_AREAS, type FacialArea, isFacialArea, isSkinConcern, PROFILE_CONCERNS, type SkinConcern } from "./skin-concerns.ts";

/** Areas the inventory describes (a concern on the T-zone is found on its parts). */
export const INVENTORY_AREAS = FACIAL_AREAS.filter((a) => a !== "t_zone" && a !== "whole_face");

export type VisibleFeature = {
  /** Stable within one inventory, e.g. "f3"; the frame check reports per feature id. */
  id: string;
  concern: SkinConcern;
  area: FacialArea;
  /** How many there are, for countable features (papules, spots, blackheads); null otherwise. */
  count: number | null;
  /** 0–100: how noticeable it is at phone size. */
  visibility: number;
  /** Short English description with the exact place, e.g. "small red papules along the left jaw". */
  description: string;
  /** Box around it, as fractions of the image (x, y = top-left): the frame check zooms in on it. */
  box: { x: number; y: number; w: number; h: number } | null;
};

export type ReferenceInventory = { version: 1; features: VisibleFeature[] };

/** Below this a feature is too faint to plan edits on. */
export const MIN_VISIBILITY = 10;

/** Validates the vision model's inventory: known concerns and areas only, sane numbers, ids assigned here. */
export function parseInventory(input: unknown): ReferenceInventory | null {
  const raw = (input as { features?: unknown } | null)?.features;
  if (!Array.isArray(raw)) return null;
  const features: VisibleFeature[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const f = item as Record<string, unknown>;
    if (!isSkinConcern(f.concern) || !isFacialArea(f.area) || f.area === "t_zone" || f.area === "whole_face") continue;
    const visibility = typeof f.visibility === "number" && Number.isFinite(f.visibility) ? Math.round(Math.min(100, Math.max(0, f.visibility))) : null;
    if (visibility === null) continue;
    const count = typeof f.count === "number" && Number.isFinite(f.count) && f.count >= 1 ? Math.min(60, Math.round(f.count)) : null;
    const description = typeof f.description === "string" ? f.description.trim().slice(0, 140) : "";
    if (!description) continue;
    features.push({ id: `f${features.length + 1}`, concern: f.concern, area: f.area, count, visibility, description, box: parseBox(f.box) });
    if (features.length === 40) break;
  }
  return { version: 1, features };
}

const fraction = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : null);

/** A box inside the image; tiny ones are fine, cropOf pads them with context. */
export function parseBox(input: unknown): VisibleFeature["box"] {
  if (typeof input !== "object" || input === null) return null;
  const b = input as Record<string, unknown>;
  const [x, y, w, h] = [fraction(b.x), fraction(b.y), fraction(b.w), fraction(b.h)];
  if (x === null || y === null || w === null || h === null || w <= 0 || h <= 0) return null;
  return { x, y, w: Math.min(w, 1 - x), h: Math.min(h, 1 - y) };
}

/**
 * Pixel crop of a box on an image of the given size, padded and squared so the feature sits in
 * context, for ImageKit's extract crop (cm-extract).
 */
export function cropOf(box: NonNullable<VisibleFeature["box"]>, width: number, height: number) {
  const pad = 0.04;
  const side = Math.max(box.w * width, box.h * height) + pad * 2 * width;
  const cx = (box.x + box.w / 2) * width;
  const cy = (box.y + box.h / 2) * height;
  const size = Math.round(Math.min(side, width, height));
  const x = Math.round(Math.min(Math.max(cx - size / 2, 0), width - size));
  const y = Math.round(Math.min(Math.max(cy - size / 2, 0), height - size));
  return { x, y, w: size, h: size };
}

/** The inventory areas a profile area covers (the T-zone is forehead, nose and chin). */
export function areasOf(area: FacialArea): FacialArea[] {
  if (area === "t_zone") return ["forehead", "nose", "chin"];
  if (area === "whole_face") return INVENTORY_AREAS;
  return [area];
}

/** Visible features of one concern in the profile's areas for it (all areas when none match). */
export function featuresFor(inventory: ReferenceInventory, concern: SkinConcern, areas: FacialArea[]) {
  const wanted = new Set(areas.flatMap(areasOf));
  const visible = inventory.features.filter((f) => f.concern === concern && f.visibility >= MIN_VISIBILITY);
  const inAreas = visible.filter((f) => wanted.has(f.area));
  // The user may name an area where the model face shows nothing; use where it does show.
  return inAreas.length > 0 ? inAreas : visible;
}

export const INVENTORY_CONCERNS = [...PROFILE_CONCERNS];
