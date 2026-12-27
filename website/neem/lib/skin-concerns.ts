// Copied from src/lib/skin-concerns.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
/**
 * Concern chips on the describe-skin screen, in display order. The keys are the values the
 * skin profile stores; labels live under `describeSkin.concerns` in the locale files.
 */
export const SKIN_CONCERNS = [
  "acne",
  "blackheads",
  "excess_oil",
  "dark_spots",
  "uneven_tone",
  "redness",
  "dryness",
  "uneven_texture",
  "large_pores",
  "dark_circles",
  "puffiness",
  "fine_lines",
] as const;

/**
 * Every concern a skin profile can hold: the chips, plus concerns that only come from the
 * free-text description (no chip of their own). Labels live under `skinConcerns`.
 */
export const PROFILE_CONCERNS = [...SKIN_CONCERNS, "flaking", "dullness"] as const;

export type SkinConcern = (typeof PROFILE_CONCERNS)[number];

/** Facial regions a concern can affect, as the profile and the simulation plan name them. */
export const FACIAL_AREAS = [
  "forehead",
  "nose",
  "cheeks",
  "chin",
  "jawline",
  "around_mouth",
  "under_eyes",
  "t_zone",
  "whole_face",
] as const;

export type FacialArea = (typeof FACIAL_AREAS)[number];

export const isSkinConcern = (value: unknown): value is SkinConcern =>
  typeof value === "string" && (PROFILE_CONCERNS as readonly string[]).includes(value);

export const isFacialArea = (value: unknown): value is FacialArea =>
  typeof value === "string" && (FACIAL_AREAS as readonly string[]).includes(value);

/** Where a concern usually shows, for concerns picked as chips without a description. */
export const DEFAULT_AREAS: Record<SkinConcern, FacialArea[]> = {
  acne: ["forehead", "cheeks", "chin"],
  blackheads: ["nose", "chin"],
  excess_oil: ["t_zone"],
  dark_spots: ["cheeks", "forehead"],
  uneven_tone: ["whole_face"],
  redness: ["cheeks", "nose"],
  dryness: ["cheeks", "around_mouth"],
  uneven_texture: ["cheeks", "forehead"],
  large_pores: ["nose", "cheeks"],
  dark_circles: ["under_eyes"],
  puffiness: ["under_eyes"],
  fine_lines: ["under_eyes", "forehead"],
  flaking: ["around_mouth", "nose"],
  dullness: ["whole_face"],
};
