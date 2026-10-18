import { useColorScheme } from "nativewind";

// JS mirror of the theme tokens in global.css, for props that can't take a
// className (gradients, shadows, tint colors). Keep both files in sync.
const light = {
  canvas: "#F7F2E8",
  canvasGlow: "#FCF8EF",
  heading: "#0B3A24",
  foreground: "#1F2937",
  foregroundMuted: "#475569",
  // Same as --color-foreground-subtle in global.css (outlines such as the task check ring).
  foregroundSubtle: "#94A3B8",
  brand: "#1F6B40",
  brandDeep: "#125230",
  onBrand: "#F7F2E8",
  mark: "#1C683E",
  accent: "#A7C4A0",
  shadow: "rgba(15, 81, 50, 0.30)",
  softShadow: "rgba(15, 81, 50, 0.10)",
  sheen: "rgba(255, 255, 255, 0.18)",
  leavesOpacity: 0.85,
  onPhoto: "#F5F2E7",
  forestDeep: "#032A17",
  // Welcome call to action: a lighter take on the forest fill in light mode.
  ctaForest: "#24774B",
  ctaForestDeep: "#125A35",
  ctaForestGlow: "#4FA374",
  ctaLight: "#F5F5EE",
  ctaLightDeep: "#E6E9DC",
  onCtaLight: "#062E1A",
  ctaLogo: "#050806",
  photoScrim: "rgba(3, 24, 12, 0.10)",
  // Soft dark halo behind light marks drawn straight on a photo or camera feed.
  photoShadow: "rgba(0, 0, 0, 0.35)",
  danger: "#EF4444",
  // Caution icons (unverified product directions): Warning #F59E0B, deepened to read on cream.
  warning: "#D97706",
  // Warm studio backdrop behind the simulation faces (transparent PNGs), top to bottom.
  studio: "#EFE9DE",
  studioDeep: "#DDD3C2",
  // Dims the screen behind a confirmation sheet.
  scrim: "rgba(3, 42, 23, 0.30)",
  // Dims the app while the side menu is open.
  drawerScrim: "rgba(3, 42, 23, 0.42)",
  // Hex ink for soft shadow lines drawn as gradients (dividers over pale photos).
  shadowInk: "#1E2A22",
  // Luxury glass (GlassSurface): warm cream tint, bright rim, soft forest shadow.
  glassTint: "rgba(252, 248, 239, 0.30)",
  glassFallback: "rgba(255, 255, 255, 0.62)",
  glassSolid: "#FCF9F2",
  glassRim: "rgba(255, 255, 255, 0.85)",
  glassSheen: "rgba(255, 255, 255, 0.45)",
  // Liquid glass on a ticked task (WaterFill): light on the forest water's surface, rim and crest.
  liquidSheen: "rgba(255, 255, 255, 0.22)",
  liquidRim: "rgba(255, 255, 255, 0.40)",
  liquidCrest: "rgba(255, 255, 255, 0.55)",
  glassShadow: "rgba(15, 81, 50, 0.12)",
  // Glass over the dark auth photo: cream enough for deep-forest text.
  glassPhotoTint: "rgba(245, 245, 238, 0.72)",
  glassPhotoFallback: "rgba(245, 245, 238, 0.86)",
  // Neem logo (assets/Neem-Logo-Assets): forest + sage forms, leaf with its vein knocked out.
  logoFront: "#1F4A33",
  logoBack: "#A9C29A",
  logoLeaf: "#3D6B47",
  logoVein: "#F1EDE2",
  // Background of the launch splash (native splash and frame 0 of the splash video).
  splash: "#F1EDE2",
  // Background of the product analysis illustration videos, so their card blends with them.
  analysisStage: "#FBF9F3",
  // Neem Plus (logo system): honey marks Plus only, never the free experience.
  plusHoney: "#C8A45A",
  plusText: "#8E6E26",
};

export type ThemeColors = typeof light;

const dark: ThemeColors = {
  canvas: "#0B110E",
  canvasGlow: "#0B110E",
  heading: "#F1ECE0",
  foreground: "#F5F3EC",
  foregroundMuted: "#A7B0AA",
  foregroundSubtle: "#78847D",
  brand: "#2C744E",
  brandDeep: "#164C30",
  onBrand: "#F7F2E8",
  mark: "#8FB898",
  accent: "#2E6B4F",
  shadow: "rgba(0, 0, 0, 0.55)",
  softShadow: "rgba(0, 0, 0, 0.35)",
  sheen: "rgba(255, 255, 255, 0.10)",
  leavesOpacity: 0.25,
  onPhoto: "#F1ECE0",
  forestDeep: "#032A17",
  ctaForest: "#0F4C2D",
  ctaForestDeep: "#032A17",
  ctaForestGlow: "#2E7A4C",
  ctaLight: "#26332C",
  ctaLightDeep: "#1A251F",
  onCtaLight: "#F1ECE0",
  ctaLogo: "#F1ECE0",
  photoScrim: "rgba(2, 12, 6, 0.40)",
  photoShadow: "rgba(0, 0, 0, 0.45)",
  danger: "#F87171",
  warning: "#FBBF24",
  studio: "#1E2622",
  studioDeep: "#0B110E",
  scrim: "rgba(0, 0, 0, 0.55)",
  drawerScrim: "rgba(0, 0, 0, 0.6)",
  shadowInk: "#000000",
  glassTint: "rgba(18, 28, 23, 0.35)",
  glassFallback: "rgba(26, 36, 31, 0.72)",
  glassSolid: "#18221D",
  glassRim: "rgba(255, 255, 255, 0.14)",
  glassSheen: "rgba(255, 255, 255, 0.07)",
  liquidSheen: "rgba(255, 255, 255, 0.12)",
  liquidRim: "rgba(255, 255, 255, 0.20)",
  liquidCrest: "rgba(255, 255, 255, 0.32)",
  glassShadow: "rgba(0, 0, 0, 0.45)",
  glassPhotoTint: "rgba(24, 36, 30, 0.45)",
  glassPhotoFallback: "rgba(30, 42, 36, 0.80)",
  // Reversed logo: cream + sage forms, leaf with a cream vein.
  logoFront: "#F5EEDC",
  logoBack: "#B9CC9F",
  logoLeaf: "#3D6B47",
  logoVein: "#F5EEDC",
  splash: "#1F4A33",
  analysisStage: "#111A15",
  plusHoney: "#E3C98A",
  plusText: "#E3C98A",
};

export const palette = { light, dark };

export function useThemeColors(): ThemeColors {
  const { colorScheme } = useColorScheme();
  return colorScheme === "dark" ? dark : light;
}
