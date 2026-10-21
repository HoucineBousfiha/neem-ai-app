import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { faceModels } from "@/db/schema";
import { type FaceFraming, parseFaceFraming } from "@/lib/face-framing";
import { authenticate, unauthorized } from "@/lib/server/clerk";

export type FaceModelsResponse = {
  /** `framing`: where the head is in the photo, so screens can frame it (null if never measured). */
  models: { id: string; gender: "female" | "male"; imagePath: string; framing: FaceFraming | null }[];
};

/** Active face models for the choose-model screen, in display order. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const rows = await db
    .select({ id: faceModels.id, gender: faceModels.gender, imagePath: faceModels.baseImagePath, framing: faceModels.framing })
    .from(faceModels)
    .where(eq(faceModels.active, true))
    .orderBy(asc(faceModels.sortOrder), asc(faceModels.slug));

  const body: FaceModelsResponse = { models: rows.map((row) => ({ ...row, framing: parseFaceFraming(row.framing) })) };
  return Response.json(body, { headers: { "Cache-Control": "private, max-age=300" } });
}
