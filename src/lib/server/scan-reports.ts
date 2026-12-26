// Server-only: "Report a problem with this analysis" on a product other people can get too (PLAN.md,
// risk 9). A shared scanned product is held back at once: other people's scans and routines go by
// their own reading until an admin has checked it. A marketplace product stays as it is (Neem
// reviewed its facts, and one report must not take a shop's product out): it waits for the admin.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { ProductScan } from "@/db/schema";
import type { ProductExtraction, ProductReportIssue } from "@/lib/product-analysis";
import { logAdminAction } from "@/lib/server/admin";
import { publicImageUrl } from "@/lib/server/imagekit";

/** Records the report, once per person and scan (sending again replaces the message while it waits, never the product it is about). False: nothing shared to check. */
export async function reportScan(scan: ProductScan, report: { issue: ProductReportIssue; note: string | null }) {
  if (!scan.productId && !scan.catalogProductId) return false;
  await db.execute(sql`
    with report as (
      insert into product_scan_reports (user_id, scan_id, product_id, catalog_product_id, issue, note, reading)
      values (${scan.userId}, ${scan.id}::uuid, ${scan.productId}::uuid, ${scan.catalogProductId}::uuid, ${report.issue}, ${report.note}, ${JSON.stringify(scan.extraction)}::jsonb)
      on conflict (user_id, scan_id) do update set issue = excluded.issue, note = excluded.note
        where product_scan_reports.status = 'open'
      returning product_id
    )
    update products set sharing = 'flagged' where id in (select product_id from report) and sharing = 'on'`);
  return true;
}

export type AdminScanReport = {
  id: string;
  /** scan: a scanned product shared between people. listing: a marketplace product. */
  kind: "scan" | "listing";
  product: { id: string; name: string; brand: string | null; category: string | null; slug: string | null; image: string | null };
  issue: ProductReportIssue;
  note: string | null;
  sentAt: string;
  /** What the person saw. */
  reading: Pick<ProductExtraction, "brand" | "name" | "category" | "ingredients" | "claims"> & { actives: string[] };
};

/** The reports waiting, oldest first. */
export async function adminScanReports(): Promise<AdminScanReport[]> {
  const { rows } = await db.execute<{
    id: string;
    issue: ProductReportIssue;
    note: string | null;
    created_at: string;
    reading: ProductExtraction;
    product_id: string | null;
    scan_name: string | null;
    scan_brand: string | null;
    scan_category: string | null;
    listing_id: string | null;
    listing_name: string | null;
    listing_brand: string | null;
    listing_category: string | null;
    slug: string | null;
    images: { path: string }[] | null;
  }>(sql`
    select r.id, r.issue, r.note, r.created_at, r.reading,
      s.id as product_id, s.name as scan_name, s.brand as scan_brand, s.category as scan_category,
      p.id as listing_id, p.name as listing_name, b.name as listing_brand, c.names->>'en' as listing_category, p.slug, p.images
    from product_scan_reports r
    left join products s on s.id = r.product_id
    left join catalog_products p on p.id = r.catalog_product_id
    left join brands b on b.id = p.brand_id
    left join categories c on c.id = p.category_id
    where r.status = 'open'
    order by r.created_at asc
    limit 100`);
  return rows.map((row) => {
    const { brand, name, category, ingredients, claims, actives } = row.reading;
    return {
      id: row.id,
      kind: row.listing_id ? "listing" : "scan",
      product: row.listing_id
        ? { id: row.listing_id, name: row.listing_name!, brand: row.listing_brand, category: row.listing_category, slug: row.slug, image: row.images?.[0] ? publicImageUrl(row.images[0].path, "w-200,h-200,c-at_max,q-80") : null }
        : { id: row.product_id!, name: row.scan_name!, brand: row.scan_brand, category: row.scan_category, slug: null, image: null },
      issue: row.issue,
      note: row.note,
      sentAt: new Date(row.created_at).toISOString(),
      reading: { brand, name, category, ingredients, claims, actives: actives.map((active) => [active.name, active.strength].filter(Boolean).join(" ")) },
    };
  });
}

/** keep: the analysis is right. stop: a scanned product is no longer shared. fixed: a marketplace product was corrected. */
export type ScanReportAction = "keep" | "stop" | "fixed";
const STATUS = { keep: "kept", stop: "stopped", fixed: "fixed" } as const;

/** Decides a report, and with it every other open one about the same product. Deciding the same way twice is a success. */
export async function resolveScanReport(adminId: string, reportId: string, action: ScanReportAction): Promise<"done" | "not_found" | "not_allowed"> {
  const result = await db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ status: string; product_id: string | null; catalog_product_id: string | null }>(sql`
      select status, product_id, catalog_product_id from product_scan_reports where id = ${reportId}::uuid for update`);
    const report = rows[0];
    if (!report) return { status: "not_found" as const };
    if (report.status === STATUS[action]) return { status: "repeat" as const };
    // "Stop sharing" is for scanned products, "Mark as fixed" for marketplace ones.
    if (report.status !== "open" || (action === "stop" && !report.product_id) || (action === "fixed" && !report.catalog_product_id)) return { status: "not_allowed" as const };
    await tx.execute(sql`
      update product_scan_reports set status = ${STATUS[action]}, resolved_at = now()
      where status = 'open' and (product_id = ${report.product_id}::uuid or catalog_product_id = ${report.catalog_product_id}::uuid)`);
    if (report.product_id) await tx.execute(sql`update products set sharing = ${action === "keep" ? "on" : "off"} where id = ${report.product_id}::uuid`);
    return { status: "done" as const, productId: report.product_id ?? report.catalog_product_id };
  });
  if (result.status === "repeat") return "done";
  if (result.status !== "done") return result.status;
  await logAdminAction(adminId, `scan_report.${action}`, { type: "product_scan_report", id: reportId }, { productId: result.productId });
  return "done";
}
