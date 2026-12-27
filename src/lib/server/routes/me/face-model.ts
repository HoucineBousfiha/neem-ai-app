import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/db";
import { faceModels, users } from "@/db/schema";
import { authenticate, unauthorized } from "@/lib/server/clerk";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Saves the face the next simulations run on. Nothing is made for it now: the skin is drawn on it
 * when a simulation starts.
 */
export async function PUT(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const body = (await request.json().catch(() => ({}))) as { faceModelId?: unknown };
  const faceModelId = typeof body.faceModelId === "string" && UUID.test(body.faceModelId) ? body.faceModelId : null;
  if (!faceModelId) return Response.json({ error: "invalid_face_model" }, { status: 400 });

  const [model] = await db
    .select({ id: faceModels.id })
    .from(faceModels)
    .where(and(eq(faceModels.id, faceModelId), eq(faceModels.active, true)));
  if (!model) return Response.json({ error: "invalid_face_model" }, { status: 422 });

  const updated = await db
    .update(users)
    .set({ faceModelId, updatedAt: new Date() })
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .returning({ id: users.id });
  if (updated.length === 0) return Response.json({ error: "account_not_ready" }, { status: 409 });

  return Response.json({ faceModelId });
}
