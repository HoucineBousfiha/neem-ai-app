// Server-only: import from API routes and Inngest functions, never from app screens.
//
// Face-only edits: the image model gets the bare face (forehead to chin, cheek to cheek, with a
// thin margin of hair and ear edge so the seam falls there, on the photo's plain cream), not the
// whole portrait, and the edited face is put back into the face model's photo. A smaller image is
// a faster, cheaper edit, and the rest of the hair, the ears, neck, clothes and background stay
// the photo's own pixels in every frame. Both steps are ImageKit transformations
// (crop and fill; layers), so no image is decoded here (EAS Hosting allows a request 10 CPU-ms).
//
// A face's crop is measured once, with its fill and frame images (see scripts/seed-face-models.mts).
// Faces without one, or with FACE_CROP off, are edited whole as before.
import { signedOriginalUrl, uploadPrivateFile } from "./imagekit.ts";

/** Face-only edits are tried out per environment: on where FACE_CROP is set. */
export const FACE_CROP = /^(1|true|on)$/i.test(process.env.FACE_CROP ?? "");

/**
 * The size the face is edited at: the crop's aspect (22:30) in multiples of 16, about half the
 * pixels of a whole-portrait edit (1024×1344). Placed back at the crop's own size.
 */
export const FACE_CROP_SIZE = process.env.FACE_CROP_SIZE || "704x960";

/**
 * The quality face-only edits are made at. Medium: the edit's time follows its quality, not its
 * size (Sunburst high took ~32 s at 1024×1344 and at 704×960 alike), and on the face alone, which
 * fills the frame, medium was judged good enough by the owner (2026-10-27).
 */
export const FACE_CROP_QUALITY = process.env.FACE_CROP_QUALITY || "medium";

/**
 * The bare face in a face model's photo: its box (pixels), the cream `fill` that hides everything
 * around the face in the edit's input, and the `frame` (the photo's own pixels around the face,
 * transparent over it, with a soft edge) laid over the edited face to put it back. Both images
 * are the box's size.
 */
export type FaceCrop = { x: number; y: number; width: number; height: number; fill: string; frame: string };

/** The crop stored in a face model's framing (`framing.faceCrop`); null when it has none. */
export function parseFaceCrop(framing: unknown): FaceCrop | null {
  if (typeof framing !== "object" || framing === null) return null;
  const { width, height, faceCrop } = framing as Record<string, unknown>;
  if (typeof width !== "number" || typeof height !== "number" || typeof faceCrop !== "object" || faceCrop === null) return null;
  const c = faceCrop as Record<string, unknown>;
  const px = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0;
  if (!px(c.x) || !px(c.y) || !px(c.width) || !px(c.height) || c.width === 0 || c.height === 0) return null;
  if (c.x + c.width > width || c.y + c.height > height) return null;
  if (typeof c.fill !== "string" || typeof c.frame !== "string" || !c.fill || !c.frame) return null;
  return { x: c.x, y: c.y, width: c.width, height: c.height, fill: c.fill, frame: c.frame };
}

/** An ImageKit layer source: the file's path with "/" written "@@". */
const layer = (path: string) => `i-${path.replace(/^\//, "").replace(/\//g, "@@")}`;

// Lossless PNG: ImageKit's default PNG output is lossy, which would alter every pixel of the photo.
const LOSSLESS = "f-png,lo-true";

/** What the checks and the skin reading get: the face alone, as a high-quality JPEG. */
export const FACE_VIEW = "f-jpg,q-90";

/** The crop's box cut out of a photo at the face model's geometry (the photo, or a face placed in it). */
export const faceBox = (crop: FaceCrop) => `cm-extract,x-${crop.x},y-${crop.y},w-${crop.width},h-${crop.height}`;

/**
 * The transformation that cuts the bare face out of a photo at the face model's geometry: the
 * crop's box, with the fill over everything around the face. Lossless for an edit's input;
 * FACE_VIEW for the models that only look. Layers keep `t-false`: ImageKit trims a layer's plain
 * edges by default, which would move it.
 */
export const faceInputTransform = (crop: FaceCrop, output = LOSSLESS) =>
  `${faceBox(crop)}:l-image,${layer(crop.fill)},t-false,l-end:${output}`;

/**
 * The same input from a stored edited face (`-face.png`, at the edit's size): the fill stretched
 * over it (`bw`/`bh`: the image's own size). The next edit starts from these lossless pixels,
 * never from the placed JPEG.
 */
export const editedFaceInputTransform = (crop: FaceCrop) => `l-image,${layer(crop.fill)},w-bw,h-bh,c-force,t-false,l-end:${LOSSLESS}`;

// A placed image is shown, checked and cut again, never edited: a q-95 JPEG takes ImageKit ~1 s
// to make where the lossless PNG of the whole photo took ~9 s, on every frame.
const PLACED_OUTPUT = "f-jpg,q-95";

/** The transformation that puts an edited face (any size of the crop's aspect) back into the face model's photo. */
export const placeTransform = (crop: FaceCrop, facePath: string) =>
  [
    `l-image,${layer(facePath)},w-${crop.width},h-${crop.height},c-force,t-false,lx-${crop.x},ly-${crop.y},l-end`,
    `l-image,${layer(crop.frame)},t-false,lx-${crop.x},ly-${crop.y},l-end`,
    PLACED_OUTPUT,
  ].join(":");

const PLACED = /-placed\.(jpg|png)$/;

/**
 * Whether an image is an edited face put back into its face model's photo: it has the photo's
 * size and geometry, so the crop's box still holds on it. (Earlier ones were PNG.)
 */
export const isPlaced = (path: string) => PLACED.test(path);

/**
 * The cache key of a skin reading of the face alone: its boxes are fractions of the crop, so it
 * never stands in for a reading of the whole photo (kept under the plain path).
 */
export const faceInventoryKey = (imagePath: string) => `${imagePath}#face`;

/** The edited face a placed image was made from (stored beside it by placeFace). */
export const editedFaceOf = (placedPath: string) => placedPath.replace(PLACED, "-face.png");

/**
 * Stores an edited face (base64, as the model sent it) at `<path>-face.png`, and the photo with it
 * put back at `<path>-placed.jpg` (ImageKit makes it from the URL: nothing is decoded here).
 * Returns the placed image's path.
 */
export async function placeFace(referencePath: string, crop: FaceCrop, faceBase64: string, path: string) {
  const facePath = await uploadPrivateFile(`${path}-face.png`, faceBase64);
  return uploadPrivateFile(`${path}-placed.jpg`, signedOriginalUrl(referencePath, placeTransform(crop, facePath)));
}
