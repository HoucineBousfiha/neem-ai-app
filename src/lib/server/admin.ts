// Server-only: Neem admin access (PLAN.md 7.2). Admins are rows in `admins`, granted with
// `npm run admin -- grant <email>`. Every admin route checks it on each request and records what
// it changed with logAdminAction.

import { eq } from "drizzle-orm";

import { db } from "@/db";
import { adminActions, admins } from "@/db/schema";

import { authenticate, unauthorized } from "./clerk";
import { error } from "./http";

export async function isAdmin(userId: string) {
  const [row] = await db.select({ userId: admins.userId }).from(admins).where(eq(admins.userId, userId)).limit(1);
  return Boolean(row);
}

/** The signed-in admin's id, or the response to send instead (401 signed out, 403 not an admin). */
export async function requireAdmin(request: Request): Promise<{ adminId: string } | { response: Response }> {
  const userId = await authenticate(request);
  if (!userId) return { response: unauthorized() };
  if (!(await isAdmin(userId))) return { response: error("forbidden", 403) };
  return { adminId: userId };
}

/** The audit trail: one row per admin change ("shop.approve", "product.publish", …). */
export async function logAdminAction(
  adminId: string,
  action: string,
  subject: { type: string; id: string },
  details: Record<string, unknown> = {},
) {
  await db.insert(adminActions).values({ adminId, action, subjectType: subject.type, subjectId: subject.id, details });
}
