// Copied from src/lib/face-framing.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Shared by the app and the server: no app-only imports.

/**
 * Where things are in a face model's reference photo, as fractions of its width and height.
 * Measured once per model when it is added (see scripts/seed-face-models.mts).
 */
export type FaceFraming = {
  /** Pixel size of the reference image in ImageKit. */
  width: number;
  height: number;
  /** The photo's plain studio background, so the viewer can extend it past the image edges. */
  background: string;
  /** Top of the hair and the chin, as fractions of the height: the viewer frames the head between them. */
  faceTop: number;
  faceChin: number;
};

const isFraction = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1;

export function parseFaceFraming(input: unknown): FaceFraming | null {
  if (typeof input !== "object" || input === null) return null;
  const f = input as Record<string, unknown>;
  if (
    typeof f.width !== "number" ||
    typeof f.height !== "number" ||
    f.width <= 0 ||
    f.height <= 0 ||
    typeof f.background !== "string" ||
    !/^#[0-9a-f]{6}$/i.test(f.background) ||
    !isFraction(f.faceTop) ||
    !isFraction(f.faceChin) ||
    f.faceChin <= f.faceTop
  ) {
    return null;
  }
  return {
    width: f.width,
    height: f.height,
    background: f.background,
    faceTop: f.faceTop,
    faceChin: f.faceChin,
  };
}
