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
] as const;

export type SkinConcern = (typeof SKIN_CONCERNS)[number];
