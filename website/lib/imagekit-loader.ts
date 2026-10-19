"use client";

import { imageKitUrl } from "./imagekit";

// next/image loader: ImageKit resizes and picks the format, so Next's own optimizer is never used.
export default function imageKitLoader({ src, width, quality }: { src: string; width: number; quality?: number }) {
  return imageKitUrl(src, { width, quality });
}
