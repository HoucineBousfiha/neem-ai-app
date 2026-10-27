// Seeds the face_models table from the face images in ImageKit. Safe to run again: rows are
// upserted by slug, and every face not listed here is deactivated (never deleted: simulations
// keep pointing at their face).
//   npm run db:seed
//
// A face's image is the immutable Day 0 of every simulation made on it. Never point an existing
// slug at a different image: add the new image under a new slug and remove the old entry instead.
//
// To add a face: upload its portrait to neem/face-models/ (npm run imagekit:upload), measure its
// framing (the plain background color, and the top of the hair and the chin as fractions of the
// image's height), add it below and run the script.
//
// A face can also have a `faceCrop`, for edits that send the bare face (src/lib/server/face-crop.ts):
// its box in pixels (the 22:30 aspect of FACE_CROP_SIZE), and two box-sized PNGs in
// neem/face-crops/<slug>/: `fill`, plain background color over everything but the face, and
// `frame`, the photo's own pixels around the face, transparent over it with a soft edge a few
// pixels inside the fill's. Cut from a face mask (face landmarks for the jaw and cheeks, a hair
// segmentation for the hairline), grown past it: ~70 px up into the hair, ~40 px past the cheeks
// to the ears' front edge, ~25 px under the jaw, so the seam falls in hair and shadow, never on
// open skin (a seam across the forehead showed as a band of different tone). Made by
// scripts/face-crop/build_crop.py (see its header), uploaded with npm run imagekit:upload, and
// listed in `faceCrops` below. Version their paths (…-v2.png) to replace them.
import { neon } from "@neondatabase/serverless";

process.loadEnvFile();

type FaceCrop = { x: number; y: number; width: number; height: number; fill: string; frame: string };

type Framing = {
  width: number;
  height: number;
  background: string;
  faceTop: number;
  faceChin: number;
  faceCrop?: FaceCrop;
};

type Seed = { slug: string; gender: "female" | "male"; skinTone?: string; image: string; framing: Framing };

// The V1 faces in the ImageKit library (1094×1438 studio portraits on warm cream). Display order
// within each gender tab follows this list: lightest to deepest skin, judged by eye on the photos
// (cheek lightness measured as a check). Keep new faces in that order.
const faces: Seed[] = [
  // "Freckled Auburn Beauty Portrait" in the library, copied under its slug (file names with spaces don't sign cleanly).
  {
    slug: "women-v1-05",
    gender: "female",
    skinTone: "fair",
    image: "neem/face-models/women-v1-05.png",
    framing: { width: 1094, height: 1438, background: "#E0D8C7", faceTop: 0.019, faceChin: 0.76 },
  },
  // "Minimalist East Asian Beauty Portrait" in the library, copied under its slug (file names with spaces don't sign cleanly).
  {
    slug: "women-v1-03",
    gender: "female",
    skinTone: "light",
    image: "neem/face-models/women-v1-03.png",
    framing: { width: 1094, height: 1438, background: "#E8E1D3", faceTop: 0.03, faceChin: 0.745 },
  },
  {
    slug: "women-v1-01",
    gender: "female",
    skinTone: "light-medium",
    image: "neem/face-models/3e058cd6-d6b0-473c-b084-e95489aefeea.png",
    framing: {
      width: 1094,
      height: 1438,
      background: "#EAE3D6",
      faceTop: 0.025,
      faceChin: 0.775,
    },
  },
  // "Natural Taupe Hijab Portrait" in the library, copied under its slug (file names with spaces don't sign cleanly).
  {
    slug: "women-v1-02",
    gender: "female",
    skinTone: "light-medium",
    image: "neem/face-models/women-v1-02.png",
    framing: { width: 1094, height: 1438, background: "#E8E1D3", faceTop: 0.04, faceChin: 0.76 },
  },
  // "skincare_model_woman_01" in the library (curly dark hair).
  {
    slug: "women-v1-08",
    gender: "female",
    skinTone: "light-medium",
    image: "neem/face-models/skincare_model_woman_01.png",
    framing: { width: 1094, height: 1438, background: "#EEE8D9", faceTop: 0.043, faceChin: 0.75 },
  },
  // "Natural Beauty Studio Portrait" in the library, copied under its slug (file names with spaces don't sign cleanly).
  {
    slug: "women-v1-04",
    gender: "female",
    skinTone: "medium",
    image: "neem/face-models/women-v1-04.png",
    framing: { width: 1094, height: 1438, background: "#E4DDCD", faceTop: 0.018, faceChin: 0.74 },
  },
  // "Confident South Asian Portrait with Wavy Hair" in the library, copied under its slug (file names with spaces don't sign cleanly).
  {
    slug: "women-v1-07",
    gender: "female",
    skinTone: "medium-deep",
    image: "neem/face-models/women-v1-07.png",
    framing: { width: 1094, height: 1438, background: "#E1D9CB", faceTop: 0, faceChin: 0.76 },
  },
  // "skincare_model_woman_02" in the library (braids).
  {
    slug: "women-v1-09",
    gender: "female",
    skinTone: "deep",
    image: "neem/face-models/skincare_model_woman_02.png",
    framing: { width: 1094, height: 1438, background: "#F0EADD", faceTop: 0.04, faceChin: 0.76 },
  },
  // "Natural Afro Portrait Headshot" in the library, copied under its slug (file names with spaces don't sign cleanly).
  {
    slug: "women-v1-06",
    gender: "female",
    skinTone: "deep",
    image: "neem/face-models/women-v1-06.png",
    framing: { width: 1094, height: 1438, background: "#E6DECE", faceTop: 0, faceChin: 0.75 },
  },
  // "Freckled Young Man Studio Portrait" in the library, copied under its slug (file names with spaces don't sign cleanly).
  {
    slug: "men-v1-06",
    gender: "male",
    skinTone: "fair",
    image: "neem/face-models/men-v1-06.png",
    framing: { width: 1094, height: 1438, background: "#E5DFCF", faceTop: 0, faceChin: 0.77 },
  },
  // "Studio Portrait of a Young East Asian Man" in the library, copied under its slug (file names with spaces don't sign cleanly).
  {
    slug: "men-v1-04",
    gender: "male",
    skinTone: "light",
    image: "neem/face-models/men-v1-04.png",
    framing: { width: 1094, height: 1438, background: "#E5DFCF", faceTop: 0.003, faceChin: 0.78 },
  },
  {
    slug: "men-v1-01",
    gender: "male",
    skinTone: "light",
    image: "neem/face-models/d50a1e44-dcf6-480e-8245-12e11ef1042c.png",
    framing: {
      width: 1094,
      height: 1438,
      background: "#E9E3D5",
      faceTop: 0.045,
      faceChin: 0.75,
    },
  },
  // "Composed Young Man in Traditional Collar" in the library, copied under its slug (file names with spaces don't sign cleanly).
  {
    slug: "men-v1-07",
    gender: "male",
    skinTone: "medium",
    image: "neem/face-models/men-v1-07.png",
    framing: { width: 1094, height: 1438, background: "#E1DCCF", faceTop: 0.008, faceChin: 0.77 },
  },
  // "Photorealistic Mediterranean Headshot" in the library, copied under its slug (file names with spaces don't sign cleanly).
  {
    slug: "men-v1-03",
    gender: "male",
    skinTone: "medium",
    image: "neem/face-models/men-v1-03.png",
    framing: { width: 1094, height: 1438, background: "#E7E0D1", faceTop: 0.041, faceChin: 0.8 },
  },
  // "skincare_model_man_01" in the library (short hair, stubble).
  {
    slug: "men-v1-09",
    gender: "male",
    skinTone: "medium",
    image: "neem/face-models/skincare_model_man_01.png",
    framing: { width: 1094, height: 1438, background: "#EFEADE", faceTop: 0.064, faceChin: 0.74 },
  },
  // "Warm-Toned Mediterranean Headshot" in the library, copied under its slug (file names with spaces don't sign cleanly).
  {
    slug: "men-v1-05",
    gender: "male",
    skinTone: "medium",
    image: "neem/face-models/men-v1-05.png",
    framing: { width: 1094, height: 1438, background: "#E4DDCE", faceTop: 0.015, faceChin: 0.78 },
  },
  // "Warm South Asian Studio Portrait" in the library, copied under its slug (file names with spaces don't sign cleanly).
  {
    slug: "men-v1-08",
    gender: "male",
    skinTone: "medium-deep",
    image: "neem/face-models/men-v1-08.png",
    framing: { width: 1094, height: 1438, background: "#DFD7C7", faceTop: 0, faceChin: 0.79 },
  },
  // "Centered Studio Portrait of a Young Man" in the library, copied under its slug (file names with spaces don't sign cleanly).
  {
    slug: "men-v1-02",
    gender: "male",
    skinTone: "deep",
    image: "neem/face-models/men-v1-02.png",
    framing: { width: 1094, height: 1438, background: "#E9E2D3", faceTop: 0.042, faceChin: 0.78 },
  },
];

const crop = (x: number, y: number, width: number, height: number, version = "v1") => (slug: string): FaceCrop => ({
  x,
  y,
  width,
  height,
  fill: `neem/face-crops/${slug}/fill-${version}.png`,
  frame: `neem/face-crops/${slug}/frame-${version}.png`,
});

// Each face's crop (see above), measured with scripts/face-crop/build_crop.py.
const faceCrops: Record<string, (slug: string) => FaceCrop> = {
  "women-v1-05": crop(217, 200, 704, 960),
  "women-v1-03": crop(184, 202, 726, 990),
  "women-v1-01": crop(184, 235, 726, 990, "v3"),
  "women-v1-02": crop(194, 154, 726, 990),
  "women-v1-08": crop(222, 242, 682, 930),
  "women-v1-04": crop(202, 205, 704, 960),
  "women-v1-07": crop(230, 192, 682, 930),
  "women-v1-09": crop(174, 148, 748, 1020),
  "women-v1-06": crop(206, 211, 726, 990),
  "men-v1-06": crop(204, 185, 726, 990),
  "men-v1-04": crop(214, 236, 704, 960),
  "men-v1-01": crop(198, 259, 726, 990),
  "men-v1-07": crop(216, 217, 704, 960),
  "men-v1-03": crop(196, 242, 726, 990),
  "men-v1-09": crop(200, 153, 704, 960),
  "men-v1-05": crop(206, 221, 704, 960),
  "men-v1-08": crop(233, 200, 682, 930),
  "men-v1-02": crop(175, 176, 748, 1020),
};
for (const face of faces) {
  const faceCrop = faceCrops[face.slug]?.(face.slug);
  if (faceCrop) face.framing.faceCrop = faceCrop;
}

const { DATABASE_URL, IMAGEKIT_URL_ENDPOINT } = process.env;
if (!DATABASE_URL || !IMAGEKIT_URL_ENDPOINT) throw new Error("DATABASE_URL and IMAGEKIT_URL_ENDPOINT must be set in .env");

// Every face must be served by ImageKit at exactly the size its framing was measured on.
for (const face of faces) {
  const response = await fetch(`${IMAGEKIT_URL_ENDPOINT}/${face.image}?tr=orig-true`, { method: "HEAD" });
  if (!response.ok) throw new Error(`${face.image} is not in ImageKit (${response.status})`);
  for (const path of face.framing.faceCrop ? [face.framing.faceCrop.fill, face.framing.faceCrop.frame] : []) {
    const asset = await fetch(`${IMAGEKIT_URL_ENDPOINT}/${path}?tr=orig-true`, { method: "HEAD" });
    if (!asset.ok) throw new Error(`${path} is not in ImageKit (${asset.status})`);
  }
}

const sql = neon(DATABASE_URL);
for (const [index, face] of faces.entries()) {
  await sql`
    insert into face_models (slug, gender, skin_tone, base_image_path, framing, sort_order, active)
    values (${face.slug}, ${face.gender}, ${face.skinTone ?? null}, ${face.image}, ${JSON.stringify(face.framing)}::jsonb, ${index}, true)
    on conflict (slug) do update set
      gender = excluded.gender,
      skin_tone = excluded.skin_tone,
      framing = excluded.framing,
      sort_order = excluded.sort_order,
      active = true`;
  // The image of an existing slug never changes (see above).
  const [row] = await sql`select base_image_path from face_models where slug = ${face.slug}`;
  if (row.base_image_path !== face.image) throw new Error(`${face.slug} already uses ${row.base_image_path}; add a new slug instead`);
}
const slugs = faces.map((f) => f.slug);
const retired = await sql`update face_models set active = false where active and not (slug = any(${slugs})) returning slug`;
console.log(`✓ ${faces.length} face models active${retired.length > 0 ? `, ${retired.length} retired` : ""}`);
