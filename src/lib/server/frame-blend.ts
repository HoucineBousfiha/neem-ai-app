// Server-only, pure: Day 30 and 60 as steps between Day 0 and the generated Day 90.
//
// Image edits can't make a partial change on request: measured on a real Plus timeline, Day 30
// and 60 came out as clear as Day 90 (fading 0.55, 0.55 and 0.52 of Day 0's features), with the
// prompt and the check both asking for less, with or without Day 90 as a guide. Day 90 is an edit
// of the same Day 0 photo at the same framing, so the two line up pixel for pixel, and a middle
// day can be the same photo part of the way from one to the other: always between them, always
// in order, the same person, ready at once and unpaid. Some edits come back moved by a pixel or
// three; the shift is measured and undone before blending (a shifted blend doubles every pore
// into a blur). A pair that doesn't line up within that is not blended: the day is generated.
import { PNG } from "pngjs";

/** Shifts (px) looked for between Day 0 and Day 90; one found at the limit may be larger: not blended. */
const MAX_SHIFT = 4;

export type Decoded = { width: number; height: number; data: Uint8Array };

export function decodePng(bytes: Uint8Array): Decoded {
  const png = PNG.sync.read(Buffer.from(bytes));
  return { width: png.width, height: png.height, data: new Uint8Array(png.data.buffer, png.data.byteOffset, png.data.length) };
}

/** Luminance of the pixel at (x, y), 0–255. */
const lum = (img: Decoded, x: number, y: number) => {
  const i = (y * img.width + x) * 4;
  return 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2];
};

/**
 * How `b` sits on `a`: the shift at which the centre of the frame (where the face is) lines up
 * best. `aligned` when the pair can be blended: same size, and a shift within the search.
 */
export function alignment(a: Decoded, b: Decoded): { aligned: boolean; dx: number; dy: number } {
  if (a.width !== b.width || a.height !== b.height) return { aligned: false, dx: 0, dy: 0 };
  const step = 2;
  const [x0, x1] = [Math.floor(a.width * 0.25), Math.floor(a.width * 0.75)];
  const [y0, y1] = [Math.floor(a.height * 0.2), Math.floor(a.height * 0.75)];
  // Horizontal gradients: they follow edges (eyes, brows, hair), which is what a shift moves.
  const grad = (img: Decoded, x: number, y: number) => lum(img, x + 1, y) - lum(img, x, y);
  const diffAt = (dx: number, dy: number) => {
    let sum = 0;
    let n = 0;
    for (let y = y0; y < y1; y += step) {
      for (let x = x0; x < x1; x += step) sum += Math.abs(grad(a, x, y) - grad(b, x + dx, y + dy));
      n += Math.ceil((x1 - x0) / step);
    }
    return sum / n;
  };
  let best = { diff: diffAt(0, 0), dx: 0, dy: 0 };
  for (let dy = -MAX_SHIFT; dy <= MAX_SHIFT; dy++) {
    for (let dx = -MAX_SHIFT; dx <= MAX_SHIFT; dx++) {
      if (dx === 0 && dy === 0) continue;
      const diff = diffAt(dx, dy);
      if (diff < best.diff) best = { diff, dx, dy };
    }
  }
  return { aligned: Math.abs(best.dx) < MAX_SHIFT && Math.abs(best.dy) < MAX_SHIFT, dx: best.dx, dy: best.dy };
}

/**
 * The photo `weight` (0–1) of the way from `from` to `to`, as PNG bytes: `to` read `dx`, `dy`
 * pixels over (see alignment) so the two line up, its edge pixels repeated where it runs out.
 */
export function blendPng(from: Decoded, to: Decoded, weight: number, dx = 0, dy = 0): Uint8Array {
  const w = Math.min(1, Math.max(0, weight));
  const { width, height } = from;
  const out = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    const ty = Math.min(height - 1, Math.max(0, y + dy));
    for (let x = 0; x < width; x++) {
      const tx = Math.min(width - 1, Math.max(0, x + dx));
      const i = (y * width + x) * 4;
      const j = (ty * width + tx) * 4;
      for (let c = 0; c < 4; c++) out.data[i + c] = Math.round(from.data[i + c] * (1 - w) + to.data[j + c] * w);
    }
  }
  return new Uint8Array(PNG.sync.write(out));
}
