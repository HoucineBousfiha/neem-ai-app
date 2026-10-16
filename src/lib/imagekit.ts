import { PixelRatio } from "react-native";

const endpoint = process.env.EXPO_PUBLIC_IMAGEKIT_URL_ENDPOINT;

// Requested widths snap up to one of these (physical pixels). Every distinct URL is a
// separate ImageKit transform (slow on first request) and a separate cache entry, so a
// small fixed set keeps URLs identical across screens and devices and stays warm on the CDN.
const WIDTH_BUCKETS = [64, 96, 128, 192, 256, 384, 512, 640, 828, 1080, 1290, 1440, 1600, 1920];

function bucket(px: number) {
  return WIDTH_BUCKETS.find((w) => w >= px) ?? WIDTH_BUCKETS[WIDTH_BUCKETS.length - 1];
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
