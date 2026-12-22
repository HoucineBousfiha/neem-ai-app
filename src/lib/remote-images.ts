import { Image } from "expo-image";
import { Dimensions, Platform } from "react-native";

import { imageKitUrl, imageKitVideoUrl } from "./imagekit";

// Every remote image the app shows, defined once so screens and the preloader
// request exactly the same URLs (and therefore hit the same cache entries).

type Window = { width: number; height: number };

/**
 * Auth backdrop photo (941×1672): drawn at 92% of the screen height so the face is framed
 * like the design, but never narrower than the screen (16:9 phones like the iPhone SE).
 */
export function authBackdropSize({ width, height }: Window) {
  const aspect = 941 / 1672;
  const imageHeight = Math.max(height * 0.92, width / aspect);
  return { width: imageHeight * aspect, height: imageHeight };
}

export const remoteImages = {
  welcomeLeaves: (w: Window) => imageKitUrl("neem/onboarding/leaves-bg.png", { width: w.width }),
  // The same leaves, softly blurred on the server: the calm backdrop behind scrolling pages (PageBackdrop).
  pageLeaves: (w: Window) => imageKitUrl("neem/onboarding/leaves-bg.png", { width: w.width, blur: 3 }),
  // Day 0 / Day 90 faces for the compare slider: same 1024×1229 canvas, aligned pixel for pixel.
  // Requested at their largest possible size (90% of the screen) so the URLs don't depend on layout.
  welcomeFaceDay0: (w: Window) => imageKitUrl("neem/onboarding/face-day0-v1.png", { width: w.width * 0.9 }),
  welcomeFaceDay90: (w: Window) => imageKitUrl("neem/onboarding/face-day90-v1.png", { width: w.width * 0.9 }),
  // Dark leaves with a water drop at the top end (design/paywall-ui/screen1-bg.png, 1024×1536): the paywall backdrop.
  paywallBackdrop: (w: Window) => imageKitUrl("neem/paywall/paywall-bg-v1.png", { width: w.width }),
  // Sunlit leaves top left, golden haze and glassy leaves below (design/paywall-ui/screen2-bg.png, 941×1672): the plans.
  // Softly blurred on the server so the bokeh stays a backdrop behind the cards.
  paywallPlansBackdrop: (w: Window) => imageKitUrl("neem/paywall/paywall-plans-bg-v1.png", { width: w.width, blur: 4 }),
  authBackdrop: (w: Window) => imageKitUrl("neem/auth/auth-bg.png", { width: authBackdropSize(w).width }),
  // Tiny pre-blurred copy for the full-bleed fill; scaling it up only adds softness.
  authBackdropBlur: () => imageKitUrl("neem/auth/auth-bg.png", { width: 32, blur: 6 }),
  envelopeIcon: () => imageKitUrl("neem/auth/envelope.svg", { width: 31 }),
  googleIcon: () => imageKitUrl("neem/auth/google-g.svg", { width: 34 }),
  // Android only: Material Symbols has no Apple logo (iOS uses the SF Symbol). Black, tinted at use.
  appleIcon: () => imageKitUrl("neem/auth/apple-logo.svg", { width: 30 }),
  // Leaves around the edges, transparent in the middle; drawn over the canvas color.
  describeSkinBackdrop: (w: Window) => imageKitUrl("neem/free-simulation/describe-skin-bg-v1.png", { width: w.width }),
  // Leaves in the bottom-left and top-right corners, transparent elsewhere; drawn inside the scan sheet.
  scanProductLeaves: (width: number) => imageKitUrl("neem/free-simulation/scan-product-bg-v1.png", { width }),
  // Sunlit leaves and their shadows on a cream wall: the header of the routine setup screen.
  routineHeader: (width: number) => imageKitUrl("neem/routine/edit-routine-bg-v1.png", { width }),
  // The same scene at night (design/edit-routine-dark.png): dark already, shown as is in dark mode.
  routineHeaderDark: (width: number) => imageKitUrl("neem/routine/edit-routine-bg-dark-v1.png", { width }),
  // Product photos; the path comes from the products table (or a routine's copy of it).
  product: (path: string, width: number) => imageKitUrl(path, { width }),
  // Leaves on the right, soft dark green on the left: the background of the Today card on Home.
  todayCard: (width: number) => imageKitUrl("neem/home/today-card-bg-v1.png", { width }),
  // A woman with closed eyes among leaves (cropped from design/Home-page-new-vision.png): the Neem Plus banner art.
  // Dark mode has its own recolored copy: light line art on the deep green card, not a bright block.
  plusBannerArt: (width: number, scheme: "light" | "dark") =>
    imageKitUrl(scheme === "dark" ? "neem/home/plus-banner-woman-dark-v1.png" : "neem/home/plus-banner-woman-v1.png", { width }),
  // Brand logos next to the product name (see lib/brand-logos.ts); single-color, tinted at use.
  brandLogo: (slug: string, width: number) => imageKitUrl(`neem/brand-logos/${slug}-v1.png`, { width }),
  // Face model portraits; the path comes from the face_models table.
  faceModel: (path: string, width: number) => imageKitUrl(path, { width }),
  // Launch animation (1080×1920, 2.75 s, ~360 KB; assets/splash-screen/render3.py): a drop falls from
  // a neem sprig, buds into the mark's leaves, the bottles rise and the crescent sweeps around them.
  // Light (cream) and dark (forest) versions; frame 0 is the plain splash background.
  splashVideo: (scheme: "light" | "dark") => imageKitVideoUrl(`neem/splash/neem-splash-${scheme}-v4.mp4`),
  // Product analysis illustrations (1080×1080, 4 s, ~250 KB): a label being scanned (looped while the
  // photo is read), then its ingredients connecting and a check (once, when it's read).
  analysisVideo: (kind: "loading" | "success", scheme: "light" | "dark") =>
    imageKitVideoUrl(`neem/product-analysis/analysis-${kind}-${scheme}-v1.mp4`),
};

function screen(): Window {
  return Dimensions.get("window");
}

export function welcomeImages() {
  const w = screen();
  return [
    remoteImages.welcomeLeaves(w),
    remoteImages.welcomeFaceDay0(w),
    remoteImages.welcomeFaceDay90(w),
  ];
}

export function authImages() {
  const w = screen();
  return [
    remoteImages.authBackdrop(w),
    remoteImages.authBackdropBlur(),
    remoteImages.envelopeIcon(),
    remoteImages.googleIcon(),
    ...(Platform.OS === "ios" ? [] : [remoteImages.appleIcon()]),
  ];
}

/**
 * Downloads images into the memory and disk caches so screens draw them on their first frame.
 * Resolves after `timeoutMs` at the latest, so a slow network never blocks the app.
 */
export function prefetchImages(urls: string[], timeoutMs = 3000) {
  return Promise.race([
    Image.prefetch(urls, "memory-disk").catch(() => false),
    new Promise<false>((resolve) => setTimeout(() => resolve(false), timeoutMs)),
  ]);
}
