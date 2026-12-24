// Server-only: which order a buyer means, a member's by number or a guest's by the token from their
// order link (only its hash is stored). Shared by orders, reviews and returns.

import { type SQL, sql } from "drizzle-orm";

import { hashOrderToken } from "@/lib/server/public-access";

/** Which order: a member's by number, or a guest's by token. */
export type OrderKey = { userId: string; number: string } | { token: string };

/** The SQL condition (over `o`, the orders table) that finds it. */
export async function whereOf(key: OrderKey): Promise<SQL> {
  return "token" in key ? sql`o.guest_token_hash = ${await hashOrderToken(key.token)}` : sql`o.user_id = ${key.userId} and o.number = ${key.number}`;
}
