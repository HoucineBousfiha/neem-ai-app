import type { SymbolViewProps } from "expo-symbols";

/**
 * The icon names categories carry (scripts/seed-marketplace.mts), as SF Symbols on iOS and Material
 * Symbols on Android. An unknown name falls back to a leaf.
 */
const ICONS: Record<string, SymbolViewProps["name"]> = {
  cleanser: { ios: "drop", android: "water_drop" },
  serum: { ios: "eyedropper", android: "colorize" },
  moisturiser: { ios: "humidity", android: "spa" },
  sunscreen: { ios: "sun.max", android: "wb_sunny" },
  toner: { ios: "drop.halffull", android: "opacity" },
  exfoliant: { ios: "sparkles", android: "auto_awesome" },
  mask: { ios: "theatermasks", android: "face_retouching_natural" },
  eye: { ios: "eye", android: "visibility" },
  treatment: { ios: "cross.vial", android: "science" },
  lip: { ios: "mouth", android: "sentiment_satisfied" },
  body: { ios: "figure.stand", android: "accessibility_new" },
  tool: { ios: "wand.and.stars", android: "brush" },
};

export const categoryIcon = (name: string | null): SymbolViewProps["name"] => (name && ICONS[name]) || { ios: "leaf", android: "eco" };
