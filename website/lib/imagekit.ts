// Every image on the site is served by ImageKit (like the app), resized and converted on the fly.
export const IMAGEKIT_ENDPOINT = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT ?? "https://ik.imagekit.io/7vnempnxqj";

export function imageKitUrl(path: string, { width, quality = 80 }: { width?: number; quality?: number } = {}) {
  const tr = [width && `w-${Math.round(width)}`, `q-${quality}`, "f-auto"].filter(Boolean).join(",");
  return `${IMAGEKIT_ENDPOINT}/${path.replace(/^\//, "")}?tr=${tr}`;
}

/** The ImageKit paths the site uses (uploaded with `npm run imagekit:upload` in the app repo). */
export const images = {
  heroBackdrop: "neem/website/hero-bg-v1.png",
  showcaseBackdrop: "neem/website/try-now-bg-v1.png",
  footerBackdrop: "neem/website/footer-bg-v1.png",
  // The app's welcome faces: same canvas, aligned pixel for pixel, for the before/after compare.
  faceDay0: "neem/onboarding/face-day0-v1.png",
  faceDay90: "neem/onboarding/face-day90-v1.png",
};
