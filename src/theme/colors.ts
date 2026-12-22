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
  // Calmer leaves behind scrolling pages (PageBackdrop): softened, veiled where content sits.
  pageLeavesOpacity: 0.6,
  pageVeil: 0.62,
  // Neem Plus banner on Home: sage card, matching the illustration's own background.
  plusBanner: "#ECEFE3",
  plusBannerCta: "#125A35",
  plusBannerCtaDeep: "#032A17",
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
  // Same as --color-severity-* in global.css: the skin concerns' icons and bars.
  severityMild: "#2E6B4F",
  severityModerate: "#F59E0B",
  severityHigh: "#8B5A2B",
  // Caution icons (unverified product directions): Warning #F59E0B, deepened to read on cream.
  warning: "#D97706",
  // Needs attention (overdue tasks): a warm honey amber that sits with forest and cream, with a
  // deeper shade and a glow for depth (gradients, discs, badges). Hex: alpha is appended to tint.
  attention: "#B7791F",
  attentionDeep: "#8A5A12",
  attentionGlow: "#E3AE52",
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
  // The Preparing screen's neon rings around the face and the product: a fresh leaf green, its glow and
  // the faint track it runs on. Hex where alpha is appended.
  neon: "#3FAE6A",
  neonGlow: "rgba(63, 174, 106, 0.45)",
  neonTrack: "rgba(63, 174, 106, 0.18)",
  // Glass over the dark auth photo: cream enough for deep-forest text.
  glassPhotoTint: "rgba(245, 245, 238, 0.72)",
  glassPhotoFallback: "rgba(245, 245, 238, 0.86)",
  // Glass over the dark paywall photo (dark in every appearance): smoky forest glass, cream rim.
  glassNightTint: "rgba(22, 38, 29, 0.30)",
  glassNightFallback: "rgba(24, 40, 31, 0.66)",
  glassNightSolid: "#1A2A21",
  glassNightRim: "rgba(255, 255, 255, 0.24)",
  glassNightSheen: "rgba(255, 255, 255, 0.16)",
  glassNightShadow: "rgba(0, 0, 0, 0.40)",
  // Darkens the paywall photo at the top and bottom, behind the headline and the actions.
  paywallScrim: "rgba(3, 18, 10, 0.55)",
  // Over the sunlit plans photo: a soft forest shade that tames its glare for cream text, deepest at the
  // bottom behind the actions and the legal text.
  plansScrimTop: "rgba(10, 26, 17, 0.46)",
  plansScrimMiddle: "rgba(10, 26, 17, 0.40)",
  plansScrimBottom: "rgba(10, 26, 17, 0.72)",
  // The Plus column of the paywall table: sunlit sage glass with a honey rim.
  plusColumnTop: "rgba(190, 206, 150, 0.30)",
  plusColumnBottom: "rgba(128, 156, 100, 0.16)",
  plusColumnRim: "rgba(227, 201, 138, 0.62)",
  plusColumnGlow: "rgba(227, 201, 138, 0.22)",
  // "Most popular" pill on the Plus column: honey gradient, top to bottom.
  plusBadgeTop: "#F0DCA4",
  plusBadgeBottom: "#CFAE62",
  // Cream call to action over the paywall photo.
  photoCta: "#F4F0E4",
  photoCtaDeep: "#DCD6C5",
  onPhotoCta: "#0B2A1B",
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
  // Neem loader on Account loading (design/neem-loading.svg): the mark's forms at 30 / 60 / 100%
  // over the halo, which also fills the leaf's gap, its vein and the progress track.
  loaderHalo: "#E3EBD7",
  loaderFormFaint: "#A8BBA6",
  loaderFormSoft: "#6D8A75",
  loaderForm: "#1F4A33",
  loaderLeaf: "#1F4A33",
  // "Check your email" illustration (EmailCodeIllustration): the envelope, the letter with the code
  // cells, and the mark on the letter (its forms, leaf and the rim around the leaf).
  emailHalo: "#E3EBD6",
  emailOrbit: "#A9C29A",
  emailBack: "#D7E3C8",
  emailFlap: "#C3D4AE",
  emailPocket: "#F5EEDC",
  emailLine: "#E4DECF",
  emailCard: "#FFFFFF",
  emailCell: "#F7F2E6",
  emailInk: "#1F4A33",
  emailSoft: "#A9C29A",
  emailLeaf: "#A9C29A",
  emailLeafSoft: "#C9D9B5",
  emailShadow: "rgba(23, 37, 28, 0.08)",
  emailAccent: "#3D6B47",
  emailOnInk: "#FAF8F2",
  emailMarkBack: "#A9C29A",
  emailMarkFront: "#3D6B47",
  emailMarkLeaf: "#1F4A33",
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
  pageLeavesOpacity: 0.2,
  pageVeil: 0.5,
  plusBanner: "#1B2820",
  plusBannerCta: "#3C8A5E",
  plusBannerCtaDeep: "#24684A",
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
  severityMild: "#7FB08D",
  severityModerate: "#FBBF24",
  severityHigh: "#C48D5C",
  warning: "#FBBF24",
  attention: "#E9B04F",
  attentionDeep: "#A9701D",
  attentionGlow: "#F6CF83",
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
  neon: "#7FD69B",
  neonGlow: "rgba(127, 214, 155, 0.40)",
  neonTrack: "rgba(127, 214, 155, 0.16)",
  glassPhotoTint: "rgba(24, 36, 30, 0.45)",
  glassPhotoFallback: "rgba(30, 42, 36, 0.80)",
  glassNightTint: "rgba(12, 22, 17, 0.38)",
  glassNightFallback: "rgba(16, 28, 22, 0.74)",
  glassNightSolid: "#141F19",
  glassNightRim: "rgba(255, 255, 255, 0.18)",
  glassNightSheen: "rgba(255, 255, 255, 0.11)",
  glassNightShadow: "rgba(0, 0, 0, 0.55)",
  paywallScrim: "rgba(1, 10, 5, 0.68)",
  // The photo is bright, so dark mode dims it to a deep forest night.
  plansScrimTop: "rgba(6, 14, 10, 0.70)",
  plansScrimMiddle: "rgba(6, 14, 10, 0.62)",
  plansScrimBottom: "rgba(6, 14, 10, 0.84)",
  plusColumnTop: "rgba(176, 194, 136, 0.24)",
  plusColumnBottom: "rgba(110, 138, 86, 0.12)",
  plusColumnRim: "rgba(227, 201, 138, 0.48)",
  plusColumnGlow: "rgba(227, 201, 138, 0.14)",
  plusBadgeTop: "#E8D39A",
  plusBadgeBottom: "#C2A257",
  photoCta: "#E9E4D6",
  photoCtaDeep: "#CBC4B2",
  onPhotoCta: "#0B2A1B",
  // Reversed logo: cream + sage forms, leaf with a cream vein.
  logoFront: "#F5EEDC",
  logoBack: "#B9CC9F",
  logoLeaf: "#3D6B47",
  logoVein: "#F5EEDC",
  splash: "#1F4A33",
  analysisStage: "#111A15",
  plusHoney: "#E3C98A",
  plusText: "#E3C98A",
  loaderHalo: "#22402C",
  loaderFormFaint: "#4F6A4F",
  loaderFormSoft: "#7D9471",
  loaderForm: "#B9CC9F",
  loaderLeaf: "#F5EEDC",
  emailHalo: "rgba(185, 204, 159, 0.14)",
  emailOrbit: "#3D6B47",
  emailBack: "#2A4535",
  emailFlap: "#355840",
  emailPocket: "#1C2E23",
  emailLine: "rgba(185, 204, 159, 0.25)",
  emailCard: "#24392C",
  emailCell: "#1C2E23",
  emailInk: "#F5EEDC",
  emailSoft: "#8FB08A",
  emailLeaf: "#3D6B47",
  emailLeafSoft: "#2E4A37",
  emailShadow: "rgba(0, 0, 0, 0.3)",
  emailAccent: "#8FB08A",
  emailOnInk: "#1F4A33",
  emailMarkBack: "#B9CC9F",
  emailMarkFront: "#F5EEDC",
  emailMarkLeaf: "#3D6B47",
};

export const palette = { light, dark };

export function useThemeColors(): ThemeColors {
  const { colorScheme } = useColorScheme();
  return colorScheme === "dark" ? dark : light;
}
