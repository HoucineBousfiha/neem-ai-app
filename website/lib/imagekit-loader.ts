"use client";

import { imageKitUrl } from "./imagekit";

// The widest image on the site is shown at 1140 px; 2560 covers it on 2x screens. Larger sizes
// (Next asks for up to 3840 on high-density screens) are refused by ImageKit for tall images.
const MAX_WIDTH = 2560;

// next/image loader: ImageKit resizes and picks the format, so Next's own optimizer is never used.
export default function imageKitLoader({ src, width, quality }: { src: string; width: number; quality?: number }) {
  return imageKitUrl(src, { width: Math.min(width, MAX_WIDTH), quality });
}
