import type { SkinConcern } from "@/lib/skin-concerns";

export type Severity = "mild" | "moderate" | "high";

export type ProfileConcern = {
  concern: SkinConcern;
  severity: Severity;
  /** 0–100: how strongly the concern shows, drawn as the bar's fill. */
  score: number;
};

/**
 * Placeholder profile for the static skin-profile screen. Replaced by the profile the server
 * parses from the user's description (OpenAI structured output) once that step is built.
 */
export const STATIC_SKIN_PROFILE: ProfileConcern[] = [
  { concern: "acne", severity: "moderate", score: 60 },
  { concern: "blackheads", severity: "moderate", score: 55 },
  { concern: "excess_oil", severity: "high", score: 85 },
  { concern: "dark_spots", severity: "mild", score: 35 },
  { concern: "uneven_texture", severity: "moderate", score: 50 },
];
