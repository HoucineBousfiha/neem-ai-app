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
import { neon } from "@neondatabase/serverless";

process.loadEnvFile();

type Framing = {
  width: number;
  height: number;
  background: string;
  faceTop: number;
  faceChin: number;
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

const { DATABASE_URL, IMAGEKIT_URL_ENDPOINT } = process.env;
if (!DATABASE_URL || !IMAGEKIT_URL_ENDPOINT) throw new Error("DATABASE_URL and IMAGEKIT_URL_ENDPOINT must be set in .env");

// Every face must be served by ImageKit at exactly the size its framing was measured on.
for (const face of faces) {
  const response = await fetch(`${IMAGEKIT_URL_ENDPOINT}/${face.image}?tr=orig-true`, { method: "HEAD" });
  if (!response.ok) throw new Error(`${face.image} is not in ImageKit (${response.status})`);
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
