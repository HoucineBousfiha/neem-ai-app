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
};

const pick = (c: ThemeColors, rim: string): WidgetColors => ({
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
});

// Hairline rims: the forest shadow tint on cream, the glass rim on the dark canvas.
export const widgetColors = {
  light: pick(palette.light, palette.light.softShadow),
  dark: pick(palette.dark, palette.dark.glassRim),
};
