import { PixelRatio } from "react-native";

import { bucket } from "@/lib/image-widths";

const endpoint = process.env.EXPO_PUBLIC_IMAGEKIT_URL_ENDPOINT;

/** The width bucket (physical pixels) an image drawn `width` points wide is requested at. */
export function imageWidthBucket(width: number) {
  return bucket(PixelRatio.getPixelSizeForLayoutSize(width));
}

type Options = {
  /** Rendered width in layout points; converted to physical pixels for the device. */
  width: number;
  /** Server-side Gaussian blur (1–100), far cheaper than blurring on the device. */
  blur?: number;
};

/** ImageKit delivery URL sized for the device, in the best format the client accepts. */
export function imageKitUrl(path: string, { width, blur }: Options) {
  const px = bucket(PixelRatio.getPixelSizeForLayoutSize(width));
  const transforms = [`w-${px}`, "q-80", "f-auto", ...(blur ? [`bl-${blur}`] : [])];
  return `${endpoint}/${path.replace(/^\//, "")}?tr=${transforms.join(",")}`;
}

/**
 * ImageKit delivery URL for a short, silent video that is already an H.264 MP4, served as the
 * original file. ImageKit's automatic format can pick WebM for some clients, which the native iOS
 * player can't play, and its default re-encode visibly softens gradients.
 */
export function imageKitVideoUrl(path: string) {
  return `${endpoint}/${path.replace(/^\//, "")}?tr=orig-true`;
}
