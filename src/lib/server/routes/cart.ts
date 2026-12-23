import { accountCart, parseCartLines, saveAccountCart } from "@/lib/server/marketplace/cart";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, noStore } from "@/lib/server/http";
import type { CartLine } from "@/shared/marketplace";

export type CartResponse = { lines: CartLine[] };

/** The signed-in buyer's saved cart (the device merges a guest cart into it at sign-in). */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const body: CartResponse = { lines: await accountCart(userId) };
  return Response.json(body, { headers: noStore });
}

/** Replaces the saved cart with the device's: `{ lines }`. Idempotent. */
export async function PUT(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const lines = parseCartLines((await jsonBody(request))?.lines);
  if (!lines) return error("invalid_cart", 400);
  await saveAccountCart(userId, lines);
  return new Response(null, { status: 204 });
}
