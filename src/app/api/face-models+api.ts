import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { faceModels } from "@/db/schema";
import { authenticate, unauthorized } from "@/lib/server/clerk";

export type FaceModelsResponse = {
  models: { id: string; gender: "female" | "male"; imagePath: string }[];
};

/** Active face models for the choose-model screen, in display order. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const models = await db
    .select({ id: faceModels.id, gender: faceModels.gender, imagePath: faceModels.baseImagePath })
    .from(faceModels)
    .where(eq(faceModels.active, true))
    .orderBy(asc(faceModels.sortOrder), asc(faceModels.slug));

  const body: FaceModelsResponse = { models };
  return Response.json(body, { headers: { "Cache-Control": "private, max-age=300" } });
}
