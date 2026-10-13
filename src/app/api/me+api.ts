import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/db";
import { users } from "@/db/schema";
import { inngest, userDeleteRequested, userSyncRequested } from "@/inngest/client";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { readPlus } from "@/lib/server/entitlements";
import { hasFreeSimulation } from "@/lib/server/free-credit";

const LOCALES = ["en", "fr", "ar"];

export type MeResponse = {
  /** "pending" until sync-clerk-user has created the account and checked its email for a free credit. */
  freeCreditStatus: "pending" | "granted" | "ineligible";
  freeCredits: number;
  /** True while the free credit is unused: the app opens the free simulation flow instead of Home. */
  freeSimulation: boolean;
  faceModelId: string | null;
  /** When the user saved their free simulation (ISO date), or null. */
  freeSimulationCompletedAt: string | null;
  /** Neem Plus: new simulations without credits. From the RevenueCat mirror (webhook + /api/billing/sync). */
  isPro: boolean;
};

/** The signed-in user's account state; the app polls it after sign-in until the status is decided. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const [[user], isPro] = await Promise.all([
    db
      .select({
        freeCreditStatus: users.freeCreditStatus,
        freeCredits: users.freeCredits,
        faceModelId: users.faceModelId,
        freeSimulationCompletedAt: users.freeSimulationCompletedAt,
      })
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt))),
    readPlus(userId),
  ]);

  const body: MeResponse = user
    ? {
        ...user,
        freeSimulation: hasFreeSimulation(user),
        freeSimulationCompletedAt: user.freeSimulationCompletedAt?.toISOString() ?? null,
        isPro,
      }
    : {
        freeCreditStatus: "pending",
        freeCredits: 0,
        freeSimulation: false,
        faceModelId: null,
        freeSimulationCompletedAt: null,
        isPro: false,
      };
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}

/** Called by the app after sign-in: queue a Clerk → Neon sync with the user's app language. */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const body = (await request.json().catch(() => ({}))) as { locale?: unknown };
  const locale = typeof body.locale === "string" && LOCALES.includes(body.locale) ? body.locale : undefined;

  await inngest.send(userSyncRequested.create({ userId, locale }));
  return Response.json({ status: "queued" }, { status: 202 });
}

/** "Delete account": Inngest removes the user from Neon and Clerk, which also ends every session. */
export async function DELETE(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  // One deletion per user, however many times the button is tapped.
  await inngest.send(userDeleteRequested.create({ userId }, { id: `delete-${userId}` }));
  return Response.json({ status: "queued" }, { status: 202 });
}
