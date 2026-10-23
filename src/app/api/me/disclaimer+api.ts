import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/db";
import { users } from "@/db/schema";
import { authenticate, unauthorized } from "@/lib/server/clerk";

/** Records the one-time "not medical advice" acknowledgement; the first time counts, repeats are no-ops. */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  await db
    .update(users)
    .set({ disclaimerAcceptedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(users.id, userId), isNull(users.disclaimerAcceptedAt), isNull(users.deletedAt)));
  return new Response(null, { status: 204 });
}
