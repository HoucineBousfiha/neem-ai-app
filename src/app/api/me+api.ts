import { inngest, userDeleteRequested, userSyncRequested } from "@/inngest/client";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { readAccount, syncUser } from "@/lib/server/user-sync";

const LOCALES = ["en", "fr", "ar"];

export type MeResponse = {
  /** "pending" until the account exists and its email was checked for a free credit (POST /api/me does both). */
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

/** The signed-in user's account state. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  return Response.json(await readAccount(userId), { headers: { "Cache-Control": "no-store" } });
}

/**
 * Called by the app after sign-in and on launch: syncs Clerk → Neon (creating the account and
 * deciding the free credit the first time) and returns the account, so the app can open the right
 * screen straight away. If the sync can't run here, it is queued (Inngest) and the account comes
 * back "pending"; the app then polls GET.
 */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const body = (await request.json().catch(() => ({}))) as { locale?: unknown };
  const locale = typeof body.locale === "string" && LOCALES.includes(body.locale) ? body.locale : undefined;

  let account: MeResponse | null;
  try {
    account = await syncUser(userId, locale);
  } catch (err) {
    console.warn("Inline user sync failed; queueing it:", err instanceof Error ? err.message : err);
    await inngest.send(userSyncRequested.create({ userId, locale }));
    account = null;
  }
  return Response.json(account ?? (await readAccount(userId)), { headers: { "Cache-Control": "no-store" } });
}

/** "Delete account": Inngest removes the user from Neon and Clerk, which also ends every session. */
export async function DELETE(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  // One deletion per user, however many times the button is tapped.
  await inngest.send(userDeleteRequested.create({ userId }, { id: `delete-${userId}` }));
  return Response.json({ status: "queued" }, { status: 202 });
}
