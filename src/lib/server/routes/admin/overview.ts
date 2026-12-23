import { eq, gte } from "drizzle-orm";

import { db } from "@/db";
import { catalogProducts, orders, productCorrections, returnRequests, shops, shopVerifications } from "@/db/schema";
import { requireAdmin } from "@/lib/server/admin";
import { noStore } from "@/lib/server/http";

export type AdminOverviewResponse = {
  /** What waits for an admin. */
  queues: { shops: number; verifications: number; products: number; corrections: number; disputes: number };
  /** How the marketplace is doing. */
  totals: { liveShops: number; publishedProducts: number; ordersLast7Days: number };
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** The admin dashboard's first page (website, English): the review queues and a few totals. */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;

  const weekAgo = new Date(Date.now() - 7 * DAY_MS);
  const [pendingShops, verifications, products, corrections, disputes, liveShops, publishedProducts, ordersLast7Days] = await Promise.all([
    db.$count(shops, eq(shops.status, "pending")),
    db.$count(shopVerifications, eq(shopVerifications.status, "pending")),
    db.$count(catalogProducts, eq(catalogProducts.status, "pending_review")),
    db.$count(productCorrections, eq(productCorrections.status, "open")),
    db.$count(returnRequests, eq(returnRequests.status, "disputed")),
    db.$count(shops, eq(shops.status, "approved")),
    db.$count(catalogProducts, eq(catalogProducts.status, "published")),
    db.$count(orders, gte(orders.placedAt, weekAgo)),
  ]);

  const body: AdminOverviewResponse = {
    queues: { shops: pendingShops, verifications, products, corrections, disputes },
    totals: { liveShops, publishedProducts, ordersLast7Days },
  };
  return Response.json(body, { headers: noStore });
}
