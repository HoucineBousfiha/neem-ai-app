// Shared by the app and the server.

// Requested widths snap up to one of these (physical pixels). Every distinct URL is a
// separate ImageKit transform (slow on first request) and a separate cache entry, so a
// small fixed set keeps URLs identical across screens and devices and stays warm on the CDN.
export const WIDTH_BUCKETS = [64, 96, 128, 192, 256, 384, 512, 640, 828, 1080, 1290, 1440, 1600, 1920];

export function bucket(px: number) {
  return WIDTH_BUCKETS.find((w) => w >= px) ?? WIDTH_BUCKETS[WIDTH_BUCKETS.length - 1];
}
