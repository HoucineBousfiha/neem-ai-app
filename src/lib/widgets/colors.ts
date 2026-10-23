import { palette, type ThemeColors } from "@/theme/colors";

/**
 * The widgets' colors, taken from the app's theme tokens (light and dark): cream or deep forest
 * canvas, a solid card, forest text and marks, and the warm terracotta used sparingly.
 */
export type WidgetColors = {
  canvas: string;
  card: string;
  heading: string;
  text: string;
  muted: string;
  subtle: string;
  mark: string;
  brand: string;
  onBrand: string;
  accent: string;
  warm: string;
  studio: string;
  rim: string;
  /** The signed-out backdrop's scrim, from the canvas under the words to clear over the leaves. */
  veil: string;
  veilClear: string;
};

/** A theme hex color at `alpha`. */
const withAlpha = (hex: string, alpha: number) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

const pick = (c: ThemeColors, rim: string, veil: number): WidgetColors => ({
  canvas: c.canvas,
  card: c.glassSolid,
  heading: c.heading,
  text: c.foreground,
  muted: c.foregroundMuted,
  subtle: c.foregroundSubtle,
  mark: c.mark,
  brand: c.brand,
  onBrand: c.onBrand,
  accent: c.accent,
  warm: c.severityHigh,
  studio: c.studio,
  rim,
  veil: withAlpha(c.canvas, veil),
  veilClear: withAlpha(c.canvas, 0),
});

// Hairline rims: the forest shadow tint on cream, the glass rim on the dark canvas. The night photo
// is busier under the words than the sunlit one, so its scrim is a little denser.
export const widgetColors = {
  light: pick(palette.light, palette.light.softShadow, 0.86),
  dark: pick(palette.dark, palette.dark.glassRim, 0.92),
};
