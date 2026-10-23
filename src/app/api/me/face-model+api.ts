import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/db";
import { faceModels, skinProfiles, users } from "@/db/schema";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { hasPlus } from "@/lib/server/entitlements";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Saves the face picked on the choose-model screen; the next simulation step builds on it. Without
 * Plus, only before the skin is described (the free simulation's face is then kept).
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

  // Once the skin is described, without Plus the face stays the one it was described on: showing
  // that skin on another face is a new paid edit (a Neem Plus feature).
  const [profile] = await db.select({ id: skinProfiles.id }).from(skinProfiles).where(eq(skinProfiles.userId, userId)).limit(1);
  if (profile && !(await hasPlus(userId))) return Response.json({ error: "plus_required" }, { status: 402 });

  const updated = await db
    .update(users)
    .set({ faceModelId, updatedAt: new Date() })
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .returning({ id: users.id });
  if (updated.length === 0) return Response.json({ error: "account_not_ready" }, { status: 409 });

  return Response.json({ faceModelId });
}
