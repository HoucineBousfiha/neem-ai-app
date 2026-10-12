// Seeds the face_models table and uploads their images to ImageKit. Safe to run again:
// rows are upserted by slug, and images are uploaded only when missing.
//   npm run db:seed
//
// Every face currently uses the placeholder avatar (design/user-avatr-mock.png). To ship the
// real faces, put each image in ImageKit and set its `image` below, then run the script again.
import { neon } from "@neondatabase/serverless";

import { uploadIfMissing } from "./imagekit-upload.mts";

process.loadEnvFile();

const PLACEHOLDER = { path: "neem/face-models/placeholder-v1.png", file: "design/user-avatr-mock.png" };

type Seed = { slug: string; gender: "female" | "male"; skinTone?: string; image?: string };

const faces: Seed[] = [
  ...Array.from({ length: 9 }, (_, i): Seed => ({ slug: `women-${String(i + 1).padStart(2, "0")}`, gender: "female" })),
  ...Array.from({ length: 9 }, (_, i): Seed => ({ slug: `men-${String(i + 1).padStart(2, "0")}`, gender: "male" })),
];

const { DATABASE_URL } = process.env;
if (!DATABASE_URL) throw new Error("DATABASE_URL must be set in .env");

await uploadIfMissing(PLACEHOLDER.file, PLACEHOLDER.path);

const sql = neon(DATABASE_URL);
for (const [index, face] of faces.entries()) {
  await sql`
    insert into face_models (slug, gender, skin_tone, base_image_path, sort_order)
    values (${face.slug}, ${face.gender}, ${face.skinTone ?? null}, ${face.image ?? PLACEHOLDER.path}, ${index})
    on conflict (slug) do update set
      gender = excluded.gender,
      skin_tone = excluded.skin_tone,
      base_image_path = excluded.base_image_path,
      sort_order = excluded.sort_order,
      active = true`;
}
console.log(`✓ ${faces.length} face models seeded`);
